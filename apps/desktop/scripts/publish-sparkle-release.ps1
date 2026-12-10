param(
  [Parameter(Mandatory)][string]$Version,
  [Parameter(Mandatory)][string]$Installer,
  [string]$Source = 'HEAD'
)

$ErrorActionPreference = 'Stop'
$project = 'luocheng526/yunyingbu'
$api = "https://api.github.com/repos/$project"
$branch = 'desktop-mac-channel'
$tag = "desktop-mac-v$Version"
if ($Version -notmatch '^0\.3\.(0|[1-9]\d{0,4})$') { throw 'Invalid Mac release version' }
$file = Get-Item -LiteralPath $Installer
if ($file.Name -cne "ZhenxuanFuture-$Version-mac-universal.dmg") { throw 'Unexpected Mac installer filename' }
$releaseSource = (git rev-parse --verify "$Source^{commit}").Trim()
if ($LASTEXITCODE -ne 0 -or $releaseSource -notmatch '^[a-f0-9]{40}$') { throw 'Invalid build source' }
$env:GIT_TERMINAL_PROMPT = '0'
$env:GCM_INTERACTIVE = 'never'
$request = (@('protocol=https','host=github.com',"path=$project.git",'username=luocheng526','','') -join [char]10)
$credential = $request | git credential fill
$entry = $credential | Where-Object { $_.StartsWith('password=') } | Select-Object -First 1
if (-not $entry) { throw 'GitHub repository credential unavailable' }
$headers = @{ Authorization = 'Bearer ' + $entry.Substring(9); Accept = 'application/vnd.github+json'; 'X-GitHub-Api-Version' = '2022-11-28' }
Remove-Variable credential, entry

$approved = Invoke-RestMethod 'https://zx.xingmaierp.cc/shared/app/desktop-update.json.js' -TimeoutSec 20
if ($approved.schema -ne 1 -or [version]$Version -gt [version]$approved.version) { throw 'The site has not approved this desktop version' }
$siteAsset = "https://github.com/$project/releases/download/desktop-v$Version/desktop-update.json"
$approvedAsset = Invoke-RestMethod $siteAsset -TimeoutSec 20
if ($approvedAsset.version -cne $Version -or $approvedAsset.schema -ne 1) { throw 'Official desktop release did not match the proposed version' }
$env:ZX_SPARKLE_PUBLISHED_AT = ([datetime]$approvedAsset.publishedAt).ToUniversalTime().ToString('o')

$ref = git ls-remote --heads origin $branch
if ($LASTEXITCODE -ne 0) { throw 'Could not read the Mac channel branch' }
$parent = $null
if ($ref) {
  $parent = ($ref -split '\s+')[0]
  git fetch origin "refs/heads/$branch"
  if ($LASTEXITCODE -ne 0) { throw 'Could not fetch the Mac channel branch' }
  $previous = (git show ("${parent}:desktop-update-mac.json")) -join [char]10 | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0 -or $previous.schema -ne 1) { throw 'Invalid existing Mac channel' }
  if ([version]$previous.version -gt [version]$Version) { throw 'The Mac channel already points to a newer version' }
}

Add-Type -AssemblyName System.Security.Cryptography.ProtectedData
$vault = Join-Path $env:LOCALAPPDATA 'ZhenxuanFuture\Sparkle'
$keyPath = Join-Path $vault 'mac-release-ed25519.dpapi'
$env:ZX_SPARKLE_PUBLIC_KEY = [IO.File]::ReadAllText((Join-Path $vault 'mac-release-ed25519.pub')).Trim()
$pinnedKey = [IO.File]::ReadAllText((Join-Path $PSScriptRoot '../mac/release-public-key.txt')).Trim()
if ($pinnedKey -cne $env:ZX_SPARKLE_PUBLIC_KEY) { throw 'Local release key does not match the repository' }
$entropy = [Text.Encoding]::UTF8.GetBytes('甄选未来 Sparkle mac release v1')
$plain = [Security.Cryptography.ProtectedData]::Unprotect(
  [IO.File]::ReadAllBytes($keyPath), $entropy, [Security.Cryptography.DataProtectionScope]::CurrentUser
)
try {
  if (Test-Path Env:ZX_SPARKLE_PRIVATE_KEY_FILE) { Remove-Item Env:ZX_SPARKLE_PRIVATE_KEY_FILE }
  [Convert]::ToBase64String($plain) | node (Join-Path $PSScriptRoot 'mac-update-manifest.cjs') $Version $file.FullName
  if ($LASTEXITCODE -ne 0) { throw 'Could not create the signed Mac manifest' }
} finally { [Array]::Clear($plain, 0, $plain.Length) }

$manifestFile = Join-Path $file.DirectoryName 'desktop-update-mac.json'
$manifest = Get-Content -Raw -LiteralPath $manifestFile | ConvertFrom-Json
if ($previous -and $previous.version -eq $Version -and
    $previous.platforms.'darwin-universal'.sha256 -ne $manifest.platforms.'darwin-universal'.sha256) {
  throw 'The current Mac release already has a different image'
}

$release = $null
try { $release = Invoke-RestMethod "$api/releases/tags/$tag" -Headers $headers -TimeoutSec 20 } catch {
  if ([int]$_.Exception.Response.StatusCode -ne 404) { throw }
  $release = (Invoke-RestMethod "$api/releases?per_page=100" -Headers $headers -TimeoutSec 20) |
    Where-Object { $_.tag_name -ceq $tag } | Select-Object -First 1
}
if (-not $release) {
  $body = @{ tag_name=$tag; target_commitish=$releaseSource; name="甄选未来 Mac $Version"; draft=$true
    prerelease=$true; make_latest='false'; body='甄选未来 Mac 首批内测更新源。Apple 芯片和 Intel 通用。' } | ConvertTo-Json
  $release = Invoke-RestMethod "$api/releases" -Headers $headers -ContentType 'application/json' -Method Post -Body $body -TimeoutSec 20
}

$uploadEndpoint = $release.upload_url -replace '\{.*$', ''
if ($uploadEndpoint -cnotmatch '^https://uploads\.github\.com/repos/luocheng526/yunyingbu/releases/\d+/assets$') {
  throw 'Unexpected GitHub asset upload endpoint'
}
$localFiles = @($file.FullName, "$($file.FullName).blockmap", $manifestFile)
$assets = Invoke-RestMethod "$api/releases/$($release.id)/assets" -Headers $headers -TimeoutSec 20
foreach ($assetFile in $localFiles) {
  $info = Get-Item -LiteralPath $assetFile
  $hash = (Get-FileHash -LiteralPath $info.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  $remote = $assets | Where-Object { $_.name -ceq $info.Name } | Select-Object -First 1
  if (-not $remote) {
    if (-not $release.draft) { throw "Published release is missing $($info.Name)" }
    $url = $uploadEndpoint + '?name=' + [Uri]::EscapeDataString($info.Name)
    $remote = Invoke-RestMethod $url -Headers $headers -Method Post -InFile $info.FullName -ContentType 'application/octet-stream' -TimeoutSec 360
  }
  if ($remote.state -ne 'uploaded' -or $remote.size -ne $info.Length -or $remote.digest -cne "sha256:$hash") {
    throw "GitHub asset verification failed for $($info.Name)"
  }
}

if ($release.draft) {
  $body = @{ draft=$false; prerelease=$true; make_latest='false' } | ConvertTo-Json
  $release = Invoke-RestMethod "$api/releases/$($release.id)" -Headers $headers -Method Patch -ContentType 'application/json' -Body $body -TimeoutSec 20
}
$publishedUrl = "https://github.com/$project/releases/download/$tag/desktop-update-mac.json"
$live = $null
for ($i = 0; $i -lt 6 -and -not $live; $i++) {
  try { $live = Invoke-RestMethod $publishedUrl -TimeoutSec 30 } catch { if ($i -eq 5) { throw }; Start-Sleep -Seconds 3 }
}
if ($live.version -cne $Version -or $live.platforms.'darwin-universal'.edSignature -cne $manifest.platforms.'darwin-universal'.edSignature) {
  throw 'Public Mac release manifest verification failed'
}

$blob = (git hash-object -w --no-filters -- $manifestFile).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Could not stage the Mac channel manifest' }
$tree = node -e "const {execFileSync}=require('node:child_process'); const input=Buffer.from('100644 blob '+process.argv[1]+'\x09desktop-update-mac.json\x00'); process.stdout.write(execFileSync('git',['mktree','-z'],{input}).toString().trim())" $blob
if ($LASTEXITCODE -ne 0) { throw 'Could not stage the Mac channel tree' }
if ($parent) {
  $commit = git commit-tree $tree -p $parent -m "Publish Sparkle Mac version $Version"
} else {
  $commit = git commit-tree $tree -m "Publish Sparkle Mac version $Version"
}
if ($LASTEXITCODE -ne 0) { throw 'Could not create the Mac channel commit' }
git push origin ("${commit}:refs/heads/$branch")
if ($LASTEXITCODE -ne 0) { throw 'Could not publish the Mac update pointer' }

$raw = "https://raw.githubusercontent.com/$project/$branch/desktop-update-mac.json"
$channel = $null
for ($i = 0; $i -lt 12; $i++) {
  try {
    $channel = Invoke-RestMethod ("${raw}?rev=$commit&attempt=$i") -TimeoutSec 20
    if ($channel.version -ceq $Version -and $channel.platforms.'darwin-universal'.sha256 -ceq $manifest.platforms.'darwin-universal'.sha256) { break }
  } catch { if ($i -eq 11) { throw } }
  Start-Sleep -Seconds 4
}
if ($channel.version -cne $Version -or $channel.platforms.'darwin-universal'.sha256 -cne $manifest.platforms.'darwin-universal'.sha256) {
  throw 'Mac update pointer is awaiting CDN refresh'
}
[pscustomobject]@{version=$Version; release=$release.html_url; installer=$manifest.platforms.'darwin-universal-dmg'.url; updateFeed=$raw; checksum=$manifest.platforms.'darwin-universal'.sha256} | ConvertTo-Json -Compress
