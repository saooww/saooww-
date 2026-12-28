---
name: ardessa-voice-assistant
description: "Implement ARDESSA on-device Russian voice entry and confirm parsed transaction, debt, task, expected income or goal drafts."
---

# ARDESSA Voice Assistant

Use src/features/create/VoiceLine.tsx, voiceDraft.ts, localVoice.ts and the bundled iOS bridge. Require an explicit action to activate the microphone. If local recognition is unavailable, offer an editable text field. Avoid silent network fallback. Stop capture on cancel, lock or dismissal. Ignore obsolete results and keep audio and drafts out of telemetry and backups.

Check «такси 850 вчера», «мне Андрей должен 15 тысяч до пятницы», a planned salary, a fractional amount, conflicting currencies and a disabled account. Resolve the intended direction, wallet and date. Show the draft for confirmation, then open the authorized form once. Verify no transaction is added by transcription, cancellation or failed validation. Distinguish browser mocks from a real microphone test.
