# Downloads demo fashion photos (Unsplash license) into public/images.
# Each target has fallback URLs; first successful download wins.
$ErrorActionPreference = "Continue"
$out = Join-Path (Split-Path -Parent $PSScriptRoot) "public\images"
New-Item -ItemType Directory -Force -Path $out | Out-Null

function Get-Image($name, $urls) {
  $dest = Join-Path $out $name
  # Never overwrite images the user has replaced manually (e.g. custom hero).
  if (Test-Path $dest) {
    Write-Output "SKIP $name (already exists)"
    return
  }
  foreach ($u in $urls) {
    & curl.exe -f -s -L --max-time 60 -o $dest $u 2>$null
    if ($LASTEXITCODE -eq 0 -and (Test-Path $dest) -and (Get-Item $dest).Length -gt 20000) {
      Write-Output "OK   $name  <- $u"
      return
    }
    if (Test-Path $dest) { Remove-Item $dest -Force }
  }
  Write-Output "FAIL $name"
}

$w = "?auto=format&fit=crop&q=80"

Get-Image "hero.jpg" @(
  "https://images.pexels.com/photos/33891688/pexels-photo-33891688.jpeg?auto=compress&cs=tinysrgb&w=2400&h=1350&fit=crop&crop=faces",
  "https://images.unsplash.com/photo-1469334031218-e382a71b716b$w&w=2400&h=1350",
  "https://images.unsplash.com/photo-1490481651871-ab68de25d43d$w&w=2400&h=1350"
)
Get-Image "women-editorial.jpg" @(
  "https://images.pexels.com/photos/19169496/pexels-photo-19169496.jpeg?auto=compress&cs=tinysrgb&w=1200&h=1600&fit=crop&crop=faces",
  "https://images.unsplash.com/photo-1539109136881-3be0616acf4b$w&w=1200&h=1600",
  "https://images.unsplash.com/photo-1529139574466-a303027c1d8b$w&w=1200&h=1600"
)
Get-Image "men-editorial.jpg" @(
  "https://images.unsplash.com/photo-1507679799987-c73779587ccf$w&w=1200&h=1600",
  "https://images.unsplash.com/photo-1594938298603-c8148c4dae35$w&w=1200&h=1600",
  "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7$w&w=1200&h=1600"
)
Get-Image "collection-women.jpg" @(
  "https://images.unsplash.com/photo-1445205170230-053b83016050$w&w=1600&h=1000",
  "https://images.unsplash.com/photo-1483985988355-763728e1935b$w&w=1600&h=1000",
  "https://images.unsplash.com/photo-1441986300917-64674bd600d8$w&w=1600&h=1000"
)
Get-Image "collection-men.jpg" @(
  "https://images.unsplash.com/photo-1488161628813-04466f872be2$w&w=1600&h=1000",
  "https://images.unsplash.com/photo-1516826957135-700dedea698c$w&w=1600&h=1000",
  "https://images.unsplash.com/photo-1520975954732-35dd22299614$w&w=1600&h=1000"
)
Get-Image "story.jpg" @(
  "https://images.unsplash.com/photo-1441986300917-64674bd600d8$w&w=1600&h=1100",
  "https://images.unsplash.com/photo-1489987707025-afc232f7ea0f$w&w=1600&h=1100",
  "https://images.unsplash.com/photo-1558769132-cb1aea458c5e$w&w=1600&h=1100"
)

# --- Women products ---
Get-Image "p-w-dress.jpg" @(
  "https://images.unsplash.com/photo-1595777457583-95e059d581b8$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1566174053879-31528523f8ae$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1572804013309-59a88b7e92f1$w&w=900&h=1200"
)
Get-Image "p-w-suit.jpg" @(
  "https://images.unsplash.com/photo-1551232864-3f0890e580d9$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1612336307429-8a898d10e223$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1583496661160-fb5886a0aaaa$w&w=900&h=1200"
)
Get-Image "p-w-tee.jpg" @(
  "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1576566588028-4147f3842f27$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1562157873-818bc0726f68$w&w=900&h=1200"
)
Get-Image "p-w-trousers.jpg" @(
  "https://images.unsplash.com/photo-1594633312681-425c7b97ccd1$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1509631179647-0177331693ae$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1529139574466-a303027c1d8b$w&w=900&h=1200"
)
Get-Image "p-w-coat.jpg" @(
  "https://images.unsplash.com/photo-1544022613-e87ca75a784a$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1539533018447-63fcce2678e3$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1539109136881-3be0616acf4b$w&w=900&h=1200"
)
Get-Image "p-w-knit.jpg" @(
  "https://images.unsplash.com/photo-1434389677669-e08b4cac3105$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1556905055-8f358a7a47b2$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1445205170230-053b83016050$w&w=900&h=1200"
)

# --- Men products ---
Get-Image "p-m-tee.jpg" @(
  "https://images.unsplash.com/photo-1581655353564-df123a1eb820$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab$w&w=900&h=1200"
)
Get-Image "p-m-shirt.jpg" @(
  "https://images.unsplash.com/photo-1596755094514-f87e34085b2c$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1603252109303-2751441dd157$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1586363104862-3a5e2ab60d99$w&w=900&h=1200"
)
Get-Image "p-m-trousers.jpg" @(
  "https://images.unsplash.com/photo-1542272604-787c3835535d$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1541099649105-f69ad21f3246$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1473966968600-fa801b869a1a$w&w=900&h=1200"
)
Get-Image "p-m-suit.jpg" @(
  "https://images.unsplash.com/photo-1594938298603-c8148c4dae35$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1507679799987-c73779587ccf$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1560250097-0b93528c311a$w&w=900&h=1200"
)
Get-Image "p-m-jacket.jpg" @(
  "https://images.unsplash.com/photo-1591047139829-d91aecb6caea$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1551028719-00167b16eac5$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1520975916090-3105956dac38$w&w=900&h=1200"
)
Get-Image "p-m-knit.jpg" @(
  "https://images.unsplash.com/photo-1610652492500-ded49ceeb378$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1520975954732-35dd22299614$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1516826957135-700dedea698c$w&w=900&h=1200"
)

# --- Secondary gallery / detail shots ---
Get-Image "detail-1.jpg" @(
  "https://images.unsplash.com/photo-1556905055-8f358a7a47b2$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1523381210434-271e8be1f52b$w&w=900&h=1200"
)
Get-Image "detail-2.jpg" @(
  "https://images.unsplash.com/photo-1489987707025-afc232f7ea0f$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1441986300917-64674bd600d8$w&w=900&h=1200"
)
Get-Image "detail-3.jpg" @(
  "https://images.unsplash.com/photo-1523381210434-271e8be1f52b$w&w=900&h=1200",
  "https://images.unsplash.com/photo-1558769132-cb1aea458c5e$w&w=900&h=1200"
)

Write-Output "DONE"
Get-ChildItem $out | Select-Object Name, Length | Format-Table -AutoSize