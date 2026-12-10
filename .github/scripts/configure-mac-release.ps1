param(
  [Parameter(Mandatory)][string]$GitHubCli
)

$ErrorActionPreference = 'Stop'
$repo = 'luocheng526/yunyingbu'
$base = "repos/$repo/environments/mac-release"
$cli = (Get-Item -LiteralPath $GitHubCli).FullName

function Invoke-GitHubJson {
  param([Parameter(Mandatory)][string[]]$Arguments)
  $result = & $cli @Arguments
  if ($LASTEXITCODE -ne 0) { throw 'GitHub rejected the environment request' }
  if ($result) { ($result -join [char]10) | ConvertFrom-Json }
}

$environments = Invoke-GitHubJson -Arguments @('api', "repos/$repo/environments", '--paginate')
$environment = $environments.environments | Where-Object { $_.name -ceq 'mac-release' } | Select-Object -First 1
if (-not $environment) {
  $body = @{ deployment_branch_policy = @{ protected_branches = $false; custom_branch_policies = $true } } | ConvertTo-Json
  $environment = $body | & $cli api --method PUT $base --input -
  if ($LASTEXITCODE -ne 0) { throw 'Could not create the protected Mac release environment' }
  $environment = $environment | ConvertFrom-Json
}
if ($environment.deployment_branch_policy.custom_branch_policies -ne $true -or
    $environment.deployment_branch_policy.protected_branches -ne $false) {
  throw 'The Mac release environment must use a main-only deployment branch policy'
}
if (@($environment.protection_rules | Where-Object type -In @('required_reviewers','wait_timer')).Count) {
  throw 'The Mac release environment has additional manual gates'
}

$rules = (Invoke-GitHubJson -Arguments @('api', "$base/deployment-branch-policies")).branch_policies
if (@($rules | Where-Object { $_ -and ($_.name -cne 'main' -or $_.type -cne 'branch') }).Count) {
  throw 'The Mac release environment currently grants access to another ref'
}
if (-not ($rules | Where-Object { $_.name -ceq 'main' -and $_.type -ceq 'branch' })) {
  $null = Invoke-GitHubJson -Arguments @('api', '--method', 'POST', "$base/deployment-branch-policies",
    '-f', 'name=main', '-f', 'type=branch')
}
$rules = (Invoke-GitHubJson -Arguments @('api', "$base/deployment-branch-policies")).branch_policies
if (@($rules).Count -ne 1 -or $rules[0].name -cne 'main' -or $rules[0].type -cne 'branch') {
  throw 'Could not verify the main-only Mac release environment policy'
}

$names = & $cli secret list --repo $repo --env mac-release --json name --jq '.[].name'
if ($LASTEXITCODE -ne 0) { throw 'GitHub did not allow access to the protected environment secrets' }
if ($names -ccontains 'ZX_SPARKLE_PRIVATE_KEY_B64') {
  Write-Output 'Sparkle key already configured in the main-only Mac release environment.'
  exit 0
}
Add-Type -AssemblyName System.Security.Cryptography.ProtectedData
$vault = Join-Path $env:LOCALAPPDATA 'ZhenxuanFuture\Sparkle'
$keyPath = Join-Path $vault 'mac-release-ed25519.dpapi'
$entropy = [Text.Encoding]::UTF8.GetBytes('甄选未来 Sparkle mac release v1')
$plain = [Security.Cryptography.ProtectedData]::Unprotect(
  [IO.File]::ReadAllBytes($keyPath), $entropy, [Security.Cryptography.DataProtectionScope]::CurrentUser
)
try {
  [Convert]::ToBase64String($plain) | & $cli secret set ZX_SPARKLE_PRIVATE_KEY_B64 --repo $repo --env mac-release
  if ($LASTEXITCODE -ne 0) { throw 'GitHub did not accept the encrypted Sparkle signing key' }
} finally { [Array]::Clear($plain, 0, $plain.Length) }
$names = & $cli secret list --repo $repo --env mac-release --json name --jq '.[].name'
if ($LASTEXITCODE -ne 0 -or $names -cnotcontains 'ZX_SPARKLE_PRIVATE_KEY_B64') {
  throw 'Could not verify the Sparkle secret metadata'
}
Write-Output 'Sparkle key configured in the main-only Mac release environment.'
