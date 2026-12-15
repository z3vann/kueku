# Unduh foto kue dari Wikimedia Commons -> img/products/*.jpg
$ErrorActionPreference = 'Stop'
$dest = Join-Path $PSScriptRoot 'img\products'
New-Item -ItemType Directory -Force -Path $dest | Out-Null

# slug => judul file Commons (atau kosong = cari via search)
$map = [ordered]@{
    'kue-lapis'      = 'File:Kue Lapis.jpg'
    'kue-lumpur'     = 'File:Kue Lumpur.jpg'
    'kue-bugis'      = 'File:Kue bugis.JPG'
    'putri-salju'    = 'File:Kue putri salju.JPG'
    'kue-nastar'     = ''   # cari
    'kue-semprong'   = 'File:Kue semprong.jpg'
    'kue-cubit'      = 'File:Kue cubit.jpg'
    'pisang-goreng'  = 'File:Sepiring Pisang Goreng.jpg'
    'kue-klepon'     = 'File:Klepon Khas Tulungagung.jpg'
    'kue-semprit'    = 'File:Kue semprit.jpg'
    'kue-pancong'    = ''   # cari
    'bolu-gulung'    = ''   # cari
}

$searchFallback = @{
    'kue-nastar'   = 'nastar pineapple tart'
    'kue-pancong'  = 'kue pancong'
    'bolu-gulung'  = 'bolu gulung roll cake'
}

function Get-CommonsInfo([string]$title, [string]$search, [string]$slug) {
    if ($title) {
        $q = [uri]::EscapeDataString($title)
        $url = "https://commons.wikimedia.org/w/api.php?action=query&titles=$q&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=900&format=json"
    } else {
        $q = [uri]::EscapeDataString($search)
        $url = "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=$q&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=900&format=json"
    }
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 30 -Headers @{ 'User-Agent' = 'KueKu-school-project/1.0' }
    $j = $r.Content | ConvertFrom-Json
    $pages = @($j.query.pages.PSObject.Properties.Value)

    # filter: harus file gambar, bukan pdf/svg diagram
    $cands = $pages | Where-Object {
        $_.imageinfo -and $_.title -match '\.(jpg|jpeg|png)$' -and $_.title -notmatch 'logo|map|diagram|icon|sign'
    } | Sort-Object { if ($slug -and $_.title -imatch [regex]::Escape(($slug -replace '-',' '))) { 0 } else { 1 } }

    if (-not $cands) { $cands = $pages | Where-Object { $_.imageinfo -and $_.title -match '\.(jpg|jpeg|png)$' } }
    if (-not $cands) { return $null }

    $p = $cands | Select-Object -First 1
    $ii = $p.imageinfo[0]
    $thumb = if ($ii.thumburl) { $ii.thumburl } else { $ii.url }
    $em = $ii.extmetadata
    $artist = ''
    if ($em.Artist) { $artist = ($em.Artist.value -replace '<[^>]+>','').Trim() }
    $lic = if ($em.LicenseShortName) { $em.LicenseShortName.value } else { '' }
    return [pscustomobject]@{ Title=$p.title; Url=$thumb; Artist=$artist; License=$lic }
}

$credits = @()
$i = 0
foreach ($slug in $map.Keys) {
    $i++
    $title = $map[$slug]
    $search = if ($searchFallback[$slug]) { $searchFallback[$slug] } else { ($slug -replace '-',' ') }
    Write-Host "[$i/12] $slug ..."
    try {
        $info = Get-CommonsInfo -title $title -search $search -slug $slug
        if (-not $info) { Write-Warning "  tidak ketemu: $slug"; continue }
        $out = Join-Path $dest "$slug.jpg"
        Invoke-WebRequest -Uri $info.Url -OutFile $out -UseBasicParsing -TimeoutSec 60 -Headers @{ 'User-Agent' = 'KueKu-school-project/1.0' }
        $fi = Get-Item $out
        Write-Host "  OK $($info.Title) ($([math]::Round($fi.Length/1KB)) KB) — $($info.Artist) — $($info.License)"
        $credits += "| ``$slug.jpg`` | $($info.Title) | $($info.Artist) | $($info.License) |"
        Start-Sleep -Milliseconds 800
    } catch {
        Write-Warning "  GAGAL $slug : $($_.Exception.Message)"
    }
}

$credits | Set-Content -Path (Join-Path $PSScriptRoot '_photo_credits.txt') -Encoding UTF8
Write-Host "`nSelesai. Kredit tersimpan di _photo_credits.txt ($($credits.Count) foto)"
