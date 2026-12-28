<#
.SYNOPSIS
    Validates and pushes the latest HTML5 build of Ashes of Oakhaven to itch.io via butler.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\publish_itch.ps1
    powershell -ExecutionPolicy Bypass -File .\publish_itch.ps1 -DryRun
#>

[CmdletBinding()]
param(
    [string]$Project = 'pigglettheppig/ashes-of-oakhaven',
    [string]$Channel = 'html5',
    [switch]$SkipChecks,
    [switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

$RuntimeFiles = @(
    'index.html',
    'style.css',
    'audio.js',
    'entity.js',
    'map.js',
    'combat_sprites.js',
    'combat.js',
    'main.js'
)

$JsFiles = @(
    'audio.js',
    'entity.js',
    'map.js',
    'combat_sprites.js',
    'combat.js',
    'main.js'
)

# 1. Verify all runtime files exist
foreach ($file in $RuntimeFiles) {
    $fullPath = Join-Path $ScriptDir $file
    if (-not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
        throw "Missing required game file: $fullPath"
    }
}

# 2. Extract GAME_VERSION from entity.js
$entityPath = Join-Path $ScriptDir 'entity.js'
$entityContent = Get-Content -LiteralPath $entityPath -Raw -Encoding UTF8
$versionMatch = [regex]::Match($entityContent, "const\s+GAME_VERSION\s*=\s*'([^']+)'")
if (-not $versionMatch.Success) {
    throw "Could not extract GAME_VERSION from $entityPath"
}
$Version = $versionMatch.Groups[1].Value
Write-Host "Detected Ashes of Oakhaven version: v$Version" -ForegroundColor Cyan

# 3. Pre-publish checks (version sync + JS syntax)
if (-not $SkipChecks) {
    $indexPath = Join-Path $ScriptDir 'index.html'
    $indexContent = Get-Content -LiteralPath $indexPath -Raw -Encoding UTF8

    $assetMatches = [regex]::Matches($indexContent, '\?v=([0-9]+\.[0-9]+\.[0-9]+[^\s"'']*)')
    if ($assetMatches.Count -eq 0) {
        throw "No ?v=<version> asset tags found in index.html"
    }
    foreach ($m in $assetMatches) {
        $foundVer = $m.Groups[1].Value
        if ($foundVer -ne $Version) {
            throw "Version mismatch in index.html: found '?v=$foundVer' but entity.js GAME_VERSION is '$Version'."
        }
    }
    Write-Host "Version sync OK ($($assetMatches.Count) asset tags match v$Version)." -ForegroundColor Green

    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    if ($null -ne $nodeCmd) {
        foreach ($js in $JsFiles) {
            $jsPath = Join-Path $ScriptDir $js
            & $nodeCmd.Source --check $jsPath
            if ($LASTEXITCODE -ne 0) {
                throw "JavaScript syntax check failed for $js"
            }
        }
        Write-Host "JavaScript syntax check OK ($($JsFiles.Count) files)." -ForegroundColor Green
    } else {
        Write-Warning "Node.js not found on PATH; skipping JS syntax checks."
    }
}

# 4. Locate butler
$butlerPath = $null
$butlerCmd = Get-Command butler -ErrorAction SilentlyContinue
if ($null -ne $butlerCmd) {
    $butlerPath = $butlerCmd.Source
} else {
    $fallbackPaths = @(
        (Join-Path $env:USERPROFILE 'Downloads\butler-windows-amd64\butler.exe'),
        (Join-Path $env:LOCALAPPDATA 'itch\bin\butler.exe')
    )
    foreach ($candidate in $fallbackPaths) {
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            $butlerPath = $candidate
            break
        }
    }
}
if (-not $butlerPath) {
    throw "Could not find butler.exe on PATH or in standard locations."
}
Write-Host "Using butler: $butlerPath" -ForegroundColor DarkGray

# 5. Stage only clean runtime files and push
$target = $Project + ':' + $Channel
$stagingDir = Join-Path ([System.IO.Path]::GetTempPath()) ("ashes-of-oakhaven-itch-" + $Version + "-" + [guid]::NewGuid().ToString('N'))

try {
    New-Item -ItemType Directory -Path $stagingDir -Force | Out-Null
    foreach ($file in $RuntimeFiles) {
        Copy-Item -LiteralPath (Join-Path $ScriptDir $file) -Destination (Join-Path $stagingDir $file) -Force
    }

    $stagedItems = Get-ChildItem -LiteralPath $stagingDir -File | Sort-Object Name
    Write-Host ("Staged {0} files ({1:N1} KB) in temp folder." -f $stagedItems.Count, (($stagedItems | Measure-Object -Property Length -Sum).Sum / 1KB)) -ForegroundColor Cyan

    if ($DryRun) {
        Write-Host "[DryRun] Would execute: `"$butlerPath`" push `"$stagingDir`" `"$target`" --userversion `"$Version`"" -ForegroundColor Yellow
        foreach ($item in $stagedItems) {
            Write-Host ("  - {0} ({1:N0} bytes)" -f $item.Name, $item.Length)
        }
        return
    }

    Write-Host "Pushing v$Version to $target ..." -ForegroundColor Cyan
    & $butlerPath push $stagingDir $target --userversion $Version
    if ($LASTEXITCODE -ne 0) {
        throw "butler push failed with exit code $LASTEXITCODE"
    }

    Write-Host ""
    Write-Host "Verifying itch.io channel status:" -ForegroundColor Green
    & $butlerPath status $target
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "butler status returned exit code $LASTEXITCODE"
    }

    Write-Host ""
    Write-Host "Successfully published Ashes of Oakhaven v$Version to $target!" -ForegroundColor Green
}
finally {
    if (Test-Path -LiteralPath $stagingDir) {
        Remove-Item -LiteralPath $stagingDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
