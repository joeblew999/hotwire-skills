#!/usr/bin/env bash
# Tiles the three windows across the main screen: the web app left, Android middle, iOS (Device Hub) right.
# macOS lets a script move other apps' windows only with Accessibility access for the terminal running it.
if ! osascript <<'APPLESCRIPT' 2>/dev/null
tell application "Finder" to set screenBounds to bounds of window of desktop
set screenWidth to item 3 of screenBounds
set screenHeight to item 4 of screenBounds
set column to screenWidth div 3
tell application "System Events"
  set placements to {{"Google Chrome", 0}, {"qemu-system-aarch64", column}, {"DeviceHub", column * 2}, {"Simulator", column * 2}}
  repeat with placement in placements
    set processName to item 1 of placement
    if exists process processName then
      tell process processName
        if (count of windows) > 0 then
          set position of window 1 to {item 2 of placement, 25}
          set size of window 1 to {column, screenHeight - 25}
        end if
      end tell
    end if
  end repeat
end tell
APPLESCRIPT
then
  echo "To tile the windows, give your terminal Accessibility access: System Settings → Privacy & Security →" \
    "Accessibility. Then run: mise run dev:tile" >&2
  exit 1
fi
