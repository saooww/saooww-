---
name: ardessa-ios-widgets
description: "Build or verify the local ARDESSA iPhone dashboard, WidgetKit timeline, App Group and lock-screen privacy."
---

# ARDESSA iOS Widgets

Trace src/store/widgetSync.ts → src/lib/widgetSummary.ts → ios/App/Dashboard.swift → ios/Shared → ios/Widgets. Compare keys, day strings and units on both sides. A widget gets an allowlisted snapshot, never AppData. A future entry gets no amounts. Opt-in belongs to this device. Check lock, hide, reset, restore and app backgrounding, including in-flight changes. Confirm manual JSON expiration separately from the weekly schedule.

Rebuild the bundled HTML via npm run ios:prepare before node tests/widget-bundle.mjs. Test the first locked launch, local midnight and timezone switches. Run plutil and shared Swift tests when available. Xcode build, simulator, real phone and mock-bridge evidence must be reported separately. Use the same App Group in app and extension. Avoid promising a precise WidgetKit refresh time.
