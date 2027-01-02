# Read-only diagnostic for the Yandex Music desktop queue. No network, tokens, screenshots or app actions.
# Open the real queue panel in Yandex Music before running. The script prints JSON only.
param([ValidateSet('Playlist','MyWave')][string]$Mode = 'Playlist')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$exeRoot = Join-Path $env:LOCALAPPDATA 'Programs\YandexMusic'
$names = @('Яндекс Музыка.exe','YandexMusic.exe')
$windows = @(Get-Process | Where-Object {
    try { $_.MainWindowHandle -ne 0 -and $_.Path -and
        [IO.Path]::GetDirectoryName($_.Path) -eq $exeRoot -and
        [IO.Path]::GetFileName($_.Path) -in $names } catch { $false }
})
$report = [ordered]@{mode=$Mode;status='Unavailable';accessibleNodeCount=0;queueMarkers=@();panels=@()}
if ($windows.Count -ne 1) {
    $report.status = 'No unique Yandex Music window in the standard install location; open one window or check installation path'
    $report | ConvertTo-Json -Depth 8; return
}
try {
    $root = [Windows.Automation.AutomationElement]::FromHandle($windows[0].MainWindowHandle)
    $nodes = $root.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)
    $report.accessibleNodeCount = $nodes.Count
    # Match UI labels, not arbitrary playlist titles or account information.
    $queueLabel = '^(очередь воспроизведения|playback queue|далее в очереди)$'
    $queueHeading = '^далее в очереди$'
    $queueId = '^(?:playback[-_ ]?queue(?:[-_ ]?(?:list|panel|container|heading|button))?|queue[-_ ](?:list|panel|container|heading|button))$'
    $panelTypes = @('ControlType.List','ControlType.Group','ControlType.Pane','ControlType.Custom','ControlType.Tree')
    $rowTypes = @('ControlType.ListItem','ControlType.DataItem','ControlType.TreeItem','ControlType.Text','ControlType.Hyperlink','ControlType.Button','ControlType.Group','ControlType.List')
    $limit = [Math]::Min($nodes.Count,4000)
    function Describe($element) {
        $c = $element.Current
        $name = ([string]$c.Name -replace '[\p{Cc}\p{Cf}]','').Trim()
        $name = $name -replace '(?i)https?://\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,}','[redacted]'
        if ($name.Length -gt 140) { $name = $name.Substring(0,140) }
        [ordered]@{name=$name;role=$c.ControlType.ProgrammaticName}
    }
    # The current desktop has an exact "Далее в очереди" heading. Inspect
    # only a bounded list immediately after it, never a document or whole app.
    function AdjacentQueueList($heading) {
        $walker = [Windows.Automation.TreeWalker]::ControlViewWalker
        $h = $heading.Current.BoundingRectangle
        if ($h.IsEmpty -or $h.Width -le 0 -or $h.Height -le 0) { return }
        $wrapper = $heading
        for ($level=0; $level -lt 2; $level++) {
            $parent = $walker.GetParentElement($wrapper)
            if (!$parent) { return }
            $sibling = $walker.GetNextSiblingElement($wrapper)
            if ($sibling) {
                $c = $sibling.Current; $b = $c.BoundingRectangle; $p = $parent.Current.BoundingRectangle
                if (!$c.IsOffscreen -and $c.ControlType.ProgrammaticName -in $panelTypes -and
                    !$b.IsEmpty -and !$p.IsEmpty -and $b.Width -gt 0 -and $b.Height -gt 0 -and
                    $b.Top -ge ($h.Bottom-3) -and $b.Left -ge ($p.Left-3) -and $b.Right -le ($p.Right+3) -and
                    $b.Bottom -le ($p.Bottom+3) -and $b.Height -lt $p.Height) { return $sibling }
            }
            # A single small heading wrapper is allowed; do not ascend through
            # a larger panel, player, document or ancestor of unrelated controls.
            $b = $parent.Current.BoundingRectangle
            if ($parent.Current.ControlType.ProgrammaticName -notin $panelTypes -or $b.Height -gt ($h.Height+32)) { return }
            $wrapper = $parent
        }
    }
    $candidates = @()
    for ($i=0; $i -lt $limit; $i++) {
        try {
            $node=$nodes.Item($i); $c=$node.Current
            if ($c.IsOffscreen -or ($c.Name -notmatch $queueLabel -and $c.AutomationId -notmatch $queueId)) { continue }
            $marker = Describe $node
            if ($c.Name -notmatch $queueLabel) { $marker.name = '[queue control]' }
            $report.queueMarkers += $marker
            # Only inspect descendants of a visibly named queue/list panel. A toolbar
            # queue button alone never authorizes reading its parent or whole document.
            if ($c.ControlType.ProgrammaticName -in $panelTypes -and ($c.Name -match $queueLabel -or $c.AutomationId -match $queueId)) { $candidates += $node }
            if ($c.Name -match $queueHeading -and $c.ControlType.ProgrammaticName -in @('ControlType.Text','ControlType.Header','ControlType.Group','ControlType.Custom')) {
                $adjacent = AdjacentQueueList $node
                if ($adjacent) { $candidates += $adjacent }
            }
            if ($report.queueMarkers.Count -ge 20) { break }
        } catch { }
    }
    foreach ($panel in @($candidates | Select-Object -First 3)) {
        $rows = @()
        $children = $panel.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)
        for ($i=0; $i -lt [Math]::Min($children.Count,120); $i++) {
            try {
                $child=$children.Item($i); $c=$child.Current
                if (!$c.IsOffscreen -and $c.ControlType.ProgrammaticName -in $rowTypes -and $c.Name) { $rows += Describe $child }
                if ($rows.Count -ge 48) { break }
            } catch { }
        }
        $marker = Describe $panel
        if ($panel.Current.Name -notmatch $queueLabel) { $marker.name = '[queue panel]' }
        $report.panels += [ordered]@{panel=$marker;visibleRows=$rows}
    }
    $report.status = if ($report.panels.Count) {'Queue panel accessibility found; review output before sharing'} elseif ($report.queueMarkers.Count) {'Queue label found, but no named queue panel; open the queue and retry'} else {'No accessible queue panel found; open the queue and retry'}
} catch { $report.status = 'Could not read the Yandex Music accessibility tree' }
$report | ConvertTo-Json -Depth 8