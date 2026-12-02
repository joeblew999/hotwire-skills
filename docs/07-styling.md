# Styling

The example uses [daisyUI](https://daisyui.com) on [Tailwind CSS 4](https://tailwindcss.com).
[`src/app.css`](../example/src/app.css) is the whole setup:

```css
@import "tailwindcss";
@plugin "daisyui";
```

The `@tailwindcss/vite` plugin in `vite.config.ts` builds it. Tailwind finds the class names in your `.tsx`
files by itself, and there is no `tailwind.config.js`.

## Writing markup

- Reach for a daisyUI component first (`btn`, `card`, `navbar`, `list` with `list-row`, `join`, `stats`,
  `alert`, `modal`), then Tailwind utilities for layout and spacing (`flex`, `gap-2`, `p-4`).
- Take colors from the theme: `bg-base-100`, `bg-base-200`, `text-base-content/60`, `btn-primary`,
  `text-error`. They change with the theme, and fixed colors such as `text-gray-800` do not. Never use `dark:`.
- Use `primary` for the one most important action on a page.

Components: https://daisyui.com/components/ • Colors: https://daisyui.com/docs/colors/

## Themes

daisyUI ships `light` and `dark`, and follows the visitor's system setting. The navbar's toggle is a
`theme-controller` checkbox, which switches the theme with CSS alone. It has an `id` and
`data-turbo-permanent`, so Turbo keeps it, and the chosen theme, across pages:

```tsx
<label id="theme" data-turbo-permanent class="swap swap-rotate btn btn-ghost btn-sm">
  <input type="checkbox" value="dark" class="theme-controller" aria-label="Dark theme" />
  <span class="swap-off">Light</span>
  <span class="swap-on">Dark</span>
</label>
```

To pick other themes, see https://daisyui.com/docs/themes/ (`@plugin "daisyui" { themes: … }`).

## CSS of your own

Add to `src/app.css` only what classes cannot say. The example's only rule hides a web control when a phone
app draws it natively ([Hotwire Native](08-hotwire-native.md)).
