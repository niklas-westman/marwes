---
"@marwes-ui/core": patch
"@marwes-ui/presets": patch
"@marwes-ui/react": patch
"@marwes-ui/vue": patch
"@marwes-ui/svelte": patch
---

Align the Radio control with Figma in light and dark mode. The ring uses the
medium border role by default, the strong role on hover, the brand role when
pressed and the status error role when invalid. Disabled radios no longer apply
element opacity; they use the disabled surface, low border and disabled dot
roles, keep a distinct ring in forced-colors mode and take precedence over the
invalid styling. The light default surface now uses the primary surface.
