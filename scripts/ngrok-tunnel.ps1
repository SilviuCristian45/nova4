<#
.SYNOPSIS
    Runs healthchecks against the local dockerized RepLog stack and starts an ngrok HTTP tunnel.

.DESCRIPTION
    Verifies Docker daemon availability, checks that all 5 core RepLog containers
    (postgres, minio, api, web, caddy) are running and healthy, performs end-to-end
    HTTP healthchecks through Caddy (API + DB, Next.js Web, and MinIO S3 proxy),
    and then launches:
        ngrok http <Port> --host-header=<HostHeader>

.PARAMETER Port
    Local host port where Caddy is listening. Defaults to HTTP_PORT from .env.docker.local, or 80.

.PARAMETER HostHeader
    Host header forwarded by ngrok and used during HTTP healthchecks. Defaults to "localhost".

.PARAMETER ProjectName
    Explicit Docker Compose project name. When omitted, auto-detects "replog-local" first,
    then falls back to the default compose project in the repository root.

.PARAMETER AutoStart
    Automatically starts the local Docker stack via `node scripts/local-docker.mjs up --no-build`
    if no containers are currently running.

.PARAMETER Rebuild
    Used with -AutoStart to rebuild Docker images (`node scripts/local-docker.mjs up`).

.PARAMETER WaitTimeoutSec
    Maximum seconds to wait for starting containers and HTTP endpoints to become healthy. Default: 90.

.PARAMETER PollIntervalSec
    Seconds between container healthcheck polls. Default: 3.

.PARAMETER CheckOnly
    Runs all pre-flight and system healthchecks and exits without launching ngrok.

.PARAMETER NgrokArgs
    Additional arguments forwarded directly to ngrok (e.g. --domain=my-static.ngrok-free.app).

.EXAMPLE
    .\scripts\ngrok-tunnel.ps1

.EXAMPLE
    .\scripts\ngrok-tunnel.ps1 -AutoStart

.EXAMPLE
    .\scripts\ngrok-tunnel.ps1 -CheckOnly

.EXAMPLE
    .\scripts\ngrok-tunnel.ps1 -NgrokArgs "--domain=replog.ngrok-free.app"
#>
[CmdletBinding()]
param(
    [int]$Port = 0,
    [string]$HostHeader = "localhost",
    [string]$ProjectName = "",
    [switch]$AutoStart,
    [switch]$Rebuild,
    [int]$WaitTimeoutSec = 90,
    [int]$PollIntervalSec = 3,
    [switch]$CheckOnly,
    [string[]]$NgrokArgs = @()
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ComposeFile = Join-Path $RootDir "docker-compose.yml"
$LocalEnvFile = Join-Path $RootDir ".env.docker.local"
$DefaultLocalProject = "replog-local"
$CoreServices = @("postgres", "minio", "api", "web", "caddy")
$ServicesWithDockerHealthcheck = @("postgres", "api", "web")

function Write-Step {
    param([string]$Message)
    Write-Host ""
    Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Ok {
    param([string]$Message)
    Write-Host "  [OK]   $Message" -ForegroundColor Green
}

function Write-Warn {
    param([string]$Message)
    Write-Host "  [WARN] $Message" -ForegroundColor Yellow
}

function Write-Fail {
    param([string]$Message)
    Write-Host "  [FAIL] $Message" -ForegroundColor Red
}

function Write-Info {
    param([string]$Message)
    Write-Host "  [INFO] $Message" -ForegroundColor Gray
}

function Read-SimpleEnvFile {
    param([string]$Path)

    $values = @{}
    if (-not (Test-Path -LiteralPath $Path)) {
        return $values
    }

    foreach ($rawLine in Get-Content -LiteralPath $Path -Encoding UTF8) {
        $line = $rawLine.Trim()
        if ([string]::IsNullOrWhiteSpace($line) -or $line.StartsWith("#")) {
            continue
        }
        $eqIndex = $line.IndexOf("=")
        if ($eqIndex -le 0) {
            continue
        }
        $key = $line.Substring(0, $eqIndex).Trim()
        $val = $line.Substring($eqIndex + 1).Trim()
        if (
            ($val.StartsWith('"') -and $val.EndsWith('"') -and $val.Length -ge 2) -or
            ($val.StartsWith("'") -and $val.EndsWith("'") -and $val.Length -ge 2)
        ) {
            $val = $val.Substring(1, $val.Length - 2)
        }
        $values[$key] = $val
    }
    return $values
}

function Invoke-NativeCapture {
    param(
        [string]$FilePath,
        [string[]]$Arguments
    )

    $prevPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    $stdoutLines = @()
    $stderrLines = @()
    $exitCode = 1

    try {
        $rawOutput = & $FilePath @Arguments 2>&1
        $exitCode = if ($null -eq $LASTEXITCODE) { 0 } else { [int]$LASTEXITCODE }

        foreach ($item in @($rawOutput)) {
            if ($item -is [System.Management.Automation.ErrorRecord]) {
                $stderrLines += $item.ToString()
            }
            elseif ($null -ne $item) {
                $stdoutLines += $item.ToString()
            }
        }
    }
    catch {
        $exitCode = 1
        $stderrLines += $_.Exception.Message
    }
    finally {
        $ErrorActionPreference = $prevPreference
    }

    return [PSCustomObject]@{
        ExitCode    = $exitCode
        StdOutLines = $stdoutLines
        StdErrLines = $stderrLines
        StdOut      = ($stdoutLines -join [Environment]::NewLine)
        StdErr      = ($stderrLines -join [Environment]::NewLine)
    }
}

function Get-ObjectPropertyValue {
    param(
        [object]$Object,
        [string]$Name,
        [string]$Default = ""
    )

    if ($null -eq $Object) {
        return $Default
    }
    $prop = $Object.PSObject.Properties[$Name]
    if ($null -eq $prop -or $null -eq $prop.Value) {
        return $Default
    }
    return $prop.Value.ToString()
}

function ConvertFrom-ComposePsJson {
    param([string[]]$Lines)

    $nonEmpty = @($Lines | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
    if ($nonEmpty.Count -eq 0) {
        return @()
    }

    $joined = ($nonEmpty -join [Environment]::NewLine).Trim()
    if ($joined.StartsWith("[")) {
        $parsed = $joined | ConvertFrom-Json
        return @($parsed)
    }

    $items = @()
    foreach ($line in $nonEmpty) {
        $trimmed = $line.Trim()
        if ($trimmed.StartsWith("{")) {
            $items += ($trimmed | ConvertFrom-Json)
        }
    }
    return $items
}

function Get-ComposeBaseArgs {
    param(
        [string]$ComposeProject,
        [bool]$UseLocalEnvFile
    )

    $args = @("compose")
    if (-not [string]::IsNullOrWhiteSpace($ComposeProject)) {
        $args += @("-p", $ComposeProject)
    }
    if ($UseLocalEnvFile -and (Test-Path -LiteralPath $LocalEnvFile)) {
        $args += @("--env-file", $LocalEnvFile)
    }
    $args += @("-f", $ComposeFile)
    return $args
}

function Get-ComposeContainers {
    param(
        [string]$ComposeProject,
        [bool]$UseLocalEnvFile
    )

    $args = Get-ComposeBaseArgs -ComposeProject $ComposeProject -UseLocalEnvFile $UseLocalEnvFile
    $args += @("ps", "--all", "--format", "json")

    $res = Invoke-NativeCapture -FilePath "docker" -Arguments $args
    if ($res.ExitCode -ne 0) {
        return @()
    }
    return @(ConvertFrom-ComposePsJson -Lines $res.StdOutLines)
}

function Resolve-ActiveComposeContext {
    param([string]$RequestedProject)

    if (-not [string]::IsNullOrWhiteSpace($RequestedProject)) {
        $useLocal = ($RequestedProject -eq $DefaultLocalProject)
        $containers = @(Get-ComposeContainers -ComposeProject $RequestedProject -UseLocalEnvFile $useLocal)
        return [PSCustomObject]@{
            ProjectName     = $RequestedProject
            UseLocalEnvFile = $useLocal
            Containers      = $containers
        }
    }

    # Prefer the standard `npm run docker:local` stack (`replog-local`).
    $localContainers = @(Get-ComposeContainers -ComposeProject $DefaultLocalProject -UseLocalEnvFile $true)
    if ($localContainers.Count -gt 0) {
        return [PSCustomObject]@{
            ProjectName     = $DefaultLocalProject
            UseLocalEnvFile = $true
            Containers      = $localContainers
        }
    }

    # Fall back to the default compose project (e.g. started with plain `docker compose up -d`).
    $defaultContainers = @(Get-ComposeContainers -ComposeProject "" -UseLocalEnvFile $false)
    if ($defaultContainers.Count -gt 0) {
        return [PSCustomObject]@{
            ProjectName     = ""
            UseLocalEnvFile = $false
            Containers      = $defaultContainers
        }
    }

    return [PSCustomObject]@{
        ProjectName     = $DefaultLocalProject
        UseLocalEnvFile = $true
        Containers      = @()
    }
}

function Test-TcpPort {
    param(
        [string]$TargetHost = "127.0.0.1",
        [int]$TargetPort,
        [int]$TimeoutMs = 3000
    )

    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect($TargetHost, $TargetPort, $null, $null)
        if (-not $async.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) {
            return $false
        }
        $client.EndConnect($async)
        return $true
    }
    catch {
        return $false
    }
    finally {
        $client.Close()
    }
}

function Invoke-LocalHttpCheck {
    param(
        [int]$TargetPort,
        [string]$Path,
        [string]$HeaderHost,
        [int]$TimeoutMs = 5000
    )

    $url = "http://127.0.0.1:$TargetPort$Path"
    $request = [System.Net.HttpWebRequest]::Create($url)
    $request.Method = "GET"
    $request.Host = $HeaderHost
    $request.Timeout = $TimeoutMs
    $request.ReadWriteTimeout = $TimeoutMs
    $request.AllowAutoRedirect = $false
    $request.UserAgent = "RepLog-NgrokHealthcheck/1.0"

    $response = $null
    try {
        $response = $request.GetResponse()
        $statusCode = [int]$response.StatusCode
        $body = ""
        $stream = $response.GetResponseStream()
        if ($null -ne $stream) {
            $reader = New-Object System.IO.StreamReader($stream)
            try {
                $body = $reader.ReadToEnd()
            }
            finally {
                $reader.Dispose()
                $stream.Dispose()
            }
        }
        return [PSCustomObject]@{
            Reachable  = $true
            StatusCode = $statusCode
            Body       = $body
            Error      = ""
        }
    }
    catch [System.Net.WebException] {
        $webResp = $_.Exception.Response
        if ($null -ne $webResp) {
            try {
                $statusCode = [int]$webResp.StatusCode
                $body = ""
                $stream = $webResp.GetResponseStream()
                if ($null -ne $stream) {
                    $reader = New-Object System.IO.StreamReader($stream)
                    try {
                        $body = $reader.ReadToEnd()
                    }
                    finally {
                        $reader.Dispose()
                        $stream.Dispose()
                    }
                }
                return [PSCustomObject]@{
                    Reachable  = $true
                    StatusCode = $statusCode
                    Body       = $body
                    Error      = ""
                }
            }
            finally {
                $webResp.Close()
            }
        }
        return [PSCustomObject]@{
            Reachable  = $false
            StatusCode = 0
            Body       = ""
            Error      = $_.Exception.Message
        }
    }
    catch {
        return [PSCustomObject]@{
            Reachable  = $false
            StatusCode = 0
            Body       = ""
            Error      = $_.Exception.Message
        }
    }
    finally {
        if ($null -ne $response) {
            $response.Close()
        }
    }
}

function Wait-ForHttpCheck {
    param(
        [string]$Label,
        [int]$TargetPort,
        [string]$Path,
        [string]$HeaderHost,
        [scriptblock]$Validator,
        [int]$MaxWaitSec = 15
    )

    $deadline = (Get-Date).AddSeconds($MaxWaitSec)
    $lastResult = $null

    while ($true) {
        $lastResult = Invoke-LocalHttpCheck -TargetPort $TargetPort -Path $Path -HeaderHost $HeaderHost
        if (& $Validator $lastResult) {
            return [PSCustomObject]@{
                Passed = $true
                Result = $lastResult
            }
        }

        if ((Get-Date) -ge $deadline) {
            return [PSCustomObject]@{
                Passed = $false
                Result = $lastResult
            }
        }

        Start-Sleep -Seconds 2
    }
}

# ---------------------------------------------------------------------------
# 1. Resolve configuration & pre-flight tool checks
# ---------------------------------------------------------------------------
Write-Step "Pre-flight checks (environment, Docker, ngrok)"

$localEnv = Read-SimpleEnvFile -Path $LocalEnvFile
if ($Port -le 0) {
    $envPort = 0
    if ($localEnv.ContainsKey("HTTP_PORT") -and [int]::TryParse($localEnv["HTTP_PORT"], [ref]$envPort) -and $envPort -gt 0) {
        $Port = $envPort
    }
    else {
        $Port = 80
    }
}

Write-Info "Workspace:   $RootDir"
Write-Info "Target:      http://127.0.0.1:$Port (Host: $HostHeader)"

$dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
if ($null -eq $dockerCmd) {
    Write-Fail "Docker CLI was not found in PATH. Install Docker Desktop first."
    exit 1
}

$dockerInfo = Invoke-NativeCapture -FilePath "docker" -Arguments @("info", "--format", "{{.ServerVersion}}")
$dockerServerVersion = $dockerInfo.StdOut.Trim()
if ($dockerInfo.ExitCode -ne 0 -or [string]::IsNullOrWhiteSpace($dockerServerVersion)) {
    Write-Fail "Docker daemon is not running or not reachable. Start Docker Desktop and retry."
    $errDetail = if (-not [string]::IsNullOrWhiteSpace($dockerInfo.StdErr)) { $dockerInfo.StdErr.Trim() } else { $dockerInfo.StdOut.Trim() }
    if (-not [string]::IsNullOrWhiteSpace($errDetail)) {
        Write-Info $errDetail
    }
    exit 1
}
Write-Ok "Docker daemon is running (server $dockerServerVersion)"

$ngrokCmd = Get-Command ngrok -ErrorAction SilentlyContinue
if ($null -eq $ngrokCmd) {
    if ($CheckOnly) {
        Write-Warn "ngrok CLI was not found in PATH (skipped because -CheckOnly is set)."
    }
    else {
        Write-Fail "ngrok CLI was not found in PATH. Install it with: winget install Ngrok.Ngrok"
        exit 1
    }
}
else {
    $ngrokVer = Invoke-NativeCapture -FilePath "ngrok" -Arguments @("version")
    if ($ngrokVer.ExitCode -eq 0 -and -not [string]::IsNullOrWhiteSpace($ngrokVer.StdOut)) {
        Write-Ok "ngrok CLI is available ($($ngrokVer.StdOut.Trim()))"
    }
    elseif ($CheckOnly) {
        Write-Warn "ngrok CLI was found at '$($ngrokCmd.Source)', but 'ngrok version' failed: $($ngrokVer.StdErr.Trim())"
    }
    else {
        Write-Fail "ngrok CLI was found at '$($ngrokCmd.Source)', but failed to execute: $($ngrokVer.StdErr.Trim())"
        exit 1
    }
}

# ---------------------------------------------------------------------------
# 2. Docker Compose container healthchecks
# ---------------------------------------------------------------------------
Write-Step "Docker stack healthchecks (postgres, minio, api, web, caddy)"

$context = Resolve-ActiveComposeContext -RequestedProject $ProjectName

if ($context.Containers.Count -eq 0) {
    if ($AutoStart) {
        $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
        if ($null -eq $nodeCmd) {
            Write-Fail "Node.js was not found in PATH; cannot auto-start via scripts/local-docker.mjs."
            exit 1
        }
        $startArgs = @((Join-Path $RootDir "scripts\local-docker.mjs"), "up")
        if (-not $Rebuild) {
            $startArgs += "--no-build"
        }
        Write-Info "No running RepLog containers found. Starting stack: node $($startArgs -join ' ')"
        & node @startArgs
        if ($LASTEXITCODE -ne 0) {
            Write-Fail "Failed to start the local Docker stack (exit code $LASTEXITCODE)."
            exit 1
        }
        $context = Resolve-ActiveComposeContext -RequestedProject $DefaultLocalProject
    }
    else {
        Write-Fail "No RepLog Docker containers found."
        Write-Info "Start the stack with: npm run docker:local"
        Write-Info "Or re-run this script with: .\scripts\ngrok-tunnel.ps1 -AutoStart"
        exit 1
    }
}

$projectLabel = if ([string]::IsNullOrWhiteSpace($context.ProjectName)) { "(default compose project)" } else { $context.ProjectName }
Write-Info "Compose project: $projectLabel"

$deadline = (Get-Date).AddSeconds($WaitTimeoutSec)
$allContainersHealthy = $false
$lastServiceMap = @{}

while ($true) {
    $containers = @(Get-ComposeContainers -ComposeProject $context.ProjectName -UseLocalEnvFile $context.UseLocalEnvFile)
    $serviceMap = @{}
    foreach ($c in $containers) {
        $svcName = Get-ObjectPropertyValue -Object $c -Name "Service"
        if (-not [string]::IsNullOrWhiteSpace($svcName)) {
            $serviceMap[$svcName] = $c
        }
    }
    $lastServiceMap = $serviceMap

    $pending = @()
    $hardFailures = @()

    foreach ($svc in $CoreServices) {
        if (-not $serviceMap.ContainsKey($svc)) {
            $hardFailures += "$svc (missing)"
            continue
        }

        $c = $serviceMap[$svc]
        $state = (Get-ObjectPropertyValue -Object $c -Name "State").ToLowerInvariant()
        $health = (Get-ObjectPropertyValue -Object $c -Name "Health").ToLowerInvariant()

        if ($state -ne "running") {
            if ($state -eq "restarting" -or $state -eq "created") {
                $pending += "$svc ($state)"
            }
            else {
                $hardFailures += "$svc (state: $state)"
            }
            continue
        }

        if ($ServicesWithDockerHealthcheck -contains $svc) {
            if ($health -eq "healthy") {
                continue
            }
            elseif ([string]::IsNullOrWhiteSpace($health) -or $health -eq "starting") {
                $pending += "$svc (health: $(if ($health) { $health } else { 'starting' }))"
            }
            else {
                $pending += "$svc (health: $health)"
            }
        }
    }

    if ($hardFailures.Count -eq 0 -and $pending.Count -eq 0) {
        $allContainersHealthy = $true
        break
    }

    if ($hardFailures.Count -gt 0 -or (Get-Date) -ge $deadline) {
        break
    }

    Write-Host "  [WAIT] Waiting for services to become healthy: $($pending -join ', ')..." -ForegroundColor Yellow
    Start-Sleep -Seconds $PollIntervalSec
}

foreach ($svc in $CoreServices) {
    if (-not $lastServiceMap.ContainsKey($svc)) {
        Write-Fail ("{0,-10} missing" -f $svc)
        continue
    }

    $c = $lastServiceMap[$svc]
    $state = Get-ObjectPropertyValue -Object $c -Name "State"
    $health = Get-ObjectPropertyValue -Object $c -Name "Health"
    $status = Get-ObjectPropertyValue -Object $c -Name "Status"
    $healthDisplay = if ([string]::IsNullOrWhiteSpace($health)) { "n/a" } else { $health }

    $isOk = ($state.ToLowerInvariant() -eq "running") -and (
        ($ServicesWithDockerHealthcheck -notcontains $svc) -or ($health.ToLowerInvariant() -eq "healthy")
    )

    if ($isOk) {
        Write-Ok ("{0,-10} state={1,-8} health={2,-8} ({3})" -f $svc, $state, $healthDisplay, $status)
    }
    else {
        Write-Fail ("{0,-10} state={1,-8} health={2,-8} ({3})" -f $svc, $state, $healthDisplay, $status)
    }
}

if ($lastServiceMap.ContainsKey("adminer")) {
    $adm = $lastServiceMap["adminer"]
    Write-Info ("{0,-10} state={1,-8} ({2}) [optional]" -f "adminer", (Get-ObjectPropertyValue -Object $adm -Name "State"), (Get-ObjectPropertyValue -Object $adm -Name "Status"))
}

if (-not $allContainersHealthy) {
    Write-Fail "One or more core Docker services are not healthy."
    Write-Info "Inspect logs with: npm run docker:local:logs"
    exit 1
}

# ---------------------------------------------------------------------------
# 3. End-to-end HTTP healthchecks through Caddy
# ---------------------------------------------------------------------------
Write-Step "End-to-end HTTP healthchecks via Caddy (http://127.0.0.1:$Port, Host: $HostHeader)"

$httpFailures = 0

if (-not (Test-TcpPort -TargetHost "127.0.0.1" -TargetPort $Port -TimeoutMs 3000)) {
    Write-Fail "Port $Port is not accepting TCP connections on 127.0.0.1. Check Caddy port mapping."
    exit 1
}
Write-Ok "TCP port 127.0.0.1:$Port is listening"

# Check 3a: API + PostgreSQL through Caddy (/api/v1/health)
$apiCheck = Wait-ForHttpCheck -Label "API health" -TargetPort $Port -Path "/api/v1/health" -HeaderHost $HostHeader -MaxWaitSec 15 -Validator {
    param($r)
    if (-not $r.Reachable -or $r.StatusCode -ne 200) { return $false }
    try {
        $json = $r.Body | ConvertFrom-Json
        return ((Get-ObjectPropertyValue -Object $json -Name "status") -eq "ok")
    }
    catch {
        return $false
    }
}

if ($apiCheck.Passed) {
    Write-Ok "GET /api/v1/health -> HTTP 200 (status: ok, PostgreSQL connected)"
}
else {
    $r = $apiCheck.Result
    $detail = if ($r.Reachable) { "HTTP $($r.StatusCode)" } else { $r.Error }
    Write-Fail "GET /api/v1/health failed ($detail)"
    $httpFailures++
}

# Check 3b: Next.js Web through Caddy (/offline)
$webCheck = Wait-ForHttpCheck -Label "Web health" -TargetPort $Port -Path "/offline" -HeaderHost $HostHeader -MaxWaitSec 15 -Validator {
    param($r)
    return ($r.Reachable -and $r.StatusCode -eq 200)
}

if ($webCheck.Passed) {
    Write-Ok "GET /offline -> HTTP 200 (Next.js standalone web app reachable)"
}
else {
    $r = $webCheck.Result
    $detail = if ($r.Reachable) { "HTTP $($r.StatusCode)" } else { $r.Error }
    Write-Fail "GET /offline failed ($detail)"
    $httpFailures++
}

# Check 3c: MinIO S3 proxy through Caddy (/progress-photos/)
# Private bucket should reply with 403/404/400 from S3; 502/503/504 means upstream MinIO is unreachable.
$s3Check = Wait-ForHttpCheck -Label "MinIO proxy" -TargetPort $Port -Path "/progress-photos/" -HeaderHost $HostHeader -MaxWaitSec 10 -Validator {
    param($r)
    return ($r.Reachable -and $r.StatusCode -ge 200 -and $r.StatusCode -lt 500)
}

if ($s3Check.Passed) {
    Write-Ok "GET /progress-photos/ -> HTTP $($s3Check.Result.StatusCode) (Caddy -> MinIO S3 proxy reachable)"
}
else {
    $r = $s3Check.Result
    $detail = if ($r.Reachable) { "HTTP $($r.StatusCode)" } else { $r.Error }
    Write-Fail "GET /progress-photos/ failed ($detail) — Caddy cannot reach MinIO"
    $httpFailures++
}

if ($httpFailures -gt 0) {
    Write-Fail "HTTP healthchecks failed ($httpFailures error(s)). Fix the stack before exposing via ngrok."
    Write-Info "Inspect logs with: npm run docker:local:logs caddy api web"
    exit 1
}

# ---------------------------------------------------------------------------
# 4. Summary & ngrok launch
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "All Docker and HTTP healthchecks passed." -ForegroundColor Green

if ($CheckOnly) {
    exit 0
}

$ngrokCommandArgs = @("http", "$Port", "--host-header=$HostHeader")
if ($NgrokArgs.Count -gt 0) {
    $ngrokCommandArgs += $NgrokArgs
}

Write-Step "Starting ngrok tunnel"
Write-Info "Command: ngrok $($ngrokCommandArgs -join ' ')"
Write-Info "Press Ctrl+C to stop the tunnel."
Write-Host ""

& ngrok @ngrokCommandArgs
exit $LASTEXITCODE
