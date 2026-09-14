# Input & ComboBox Sizing Reference

## Global Input Sizing

**`GPMS/frontend/src/index.css`** — The `.input` class definition (~line 198). Controls `px`, `py`, `text-sm`, `h-10` (40px), `rounded`, `border`, `shadow` for all normal inputs. Also `input.input { h-10 }` which forces the height on `<input>` tags specifically.

## ComboBox Sizing

**`GPMS/frontend/src/components/ui/combobox.jsx`** — The `h-10` (40px), `px-3.5`, `rounded-[11px]`, `border`, `shadow-sm`, `bg-white` classes on the `Group` (searchable) and `AriaButton` (non-searchable) wrappers.

## Per-Page Overrides

If individual pages need different input sizes, they use Tailwind overrides inline:

- `className="input py-1 text-sm"` — shorter/denser (e.g. inline-edit rows)
- `className="input py-1.5 text-sm"` — slightly less dense
- `className="input min-h-20 resize-y"` — textarea (auto height)

## Composite Field Wrappers

- **`GPMS/frontend/src/components/DateField.jsx`** — Uses `.input` class with `h-9 py-0` override
- **`GPMS/frontend/src/components/YearField.jsx`** — Same pattern

## Search Bar (Different from Form Inputs)

**`GPMS/frontend/src/index.css`** — The `.search-input` class (~line 202). Intentionally different: `py-1`, `text-[0.8rem]`, transparent border.

## Summary

- Change `.input` in `index.css` for all form inputs.
- Change the `Group`/`AriaButton` classes in `combobox.jsx` for ComboBoxes.
- Use inline overrides (`py-1`, `h-9`, etc.) on individual pages when you need a one-off size.
