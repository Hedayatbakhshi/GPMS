import * as React from "react"
import { Check, ChevronDown, Loader2, X } from "lucide-react"
import {
  ComboBox,
  Input,
  Button as AriaButton,
  Group,
  Popover,
  ListBox,
  ListBoxItem,
  Select,
  SelectValue,
} from "react-aria-components"

import { cn } from "@/lib/utils"

/**
 * Option shape: { value, label, icon?, disabled? }
 * — value stays a string so ids from the API (numbers) must be String()'d
 *   by the caller when building options.
 * — icon is an optional React element (e.g. <Circle className="..." />) that
 *   renders before the label in both the trigger and the dropdown list.
 *
 * Server search: pass `onSearch(query)` and the list stops filtering client-
 * side — `options` are shown exactly as given and every keystroke is reported
 * to the caller (debounce there; see useAsyncOptions). `loading` swaps the
 * chevron for a spinner and shows `searchingMessage` while the list is empty.
 */
function Combobox({
  options = [],
  value,
  onChange,
  placeholder = "Select…",
  _searchPlaceholder = "Search…",
  emptyMessage = "No results found.",
  searchingMessage = "Searching…",
  onSearch,
  loading = false,
  disabled = false,
  clearable = false,
  invalid = false,
  searchable = true,
  name,
  id,
  className,
  dir: dirProp,
  ...rest
}) {
  const selected = options.find((o) => String(o.value) === String(value))

  const items = React.useMemo(
    () =>
      options.map((o) => ({
        id: String(o.value),
        label: o.label,
        icon: o.icon,
        isDisabled: !!o.disabled,
        textValue: String(o.label),
      })),
    [options]
  )

  const selectedKey = value ? String(value) : null

  const handleSelectionChange = (key) => {
    if (key === null) {
      onChange?.("")
    } else {
      onChange?.(String(key))
    }
  }

  if (searchable) {
    return <SearchableCombobox
      id={id}
      items={items}
      selectedKey={selectedKey}
      selected={selected}
      placeholder={placeholder}
      emptyMessage={emptyMessage}
      searchingMessage={searchingMessage}
      onSearch={onSearch}
      loading={loading}
      disabled={disabled}
      clearable={clearable}
      invalid={invalid}
      name={name}
      value={value}
      className={className}
      dirOverride={dirProp}
      onSelectionChange={handleSelectionChange}
      rest={rest}
    />
  }

  return <NonSearchableCombobox
    id={id}
    items={items}
    selectedKey={selectedKey}
    selected={selected}
    placeholder={placeholder}
    emptyMessage={emptyMessage}
    disabled={disabled}
    clearable={clearable}
    invalid={invalid}
    name={name}
    value={value}
    className={className}
    dirOverride={dirProp}
    onSelectionChange={handleSelectionChange}
    rest={rest}
  />
}

/* ── Popover items list (shared) ──────────────────────────────── */
function PopoverList({ items, selectedKey, emptyMessage, loading = false, searchingMessage }) {
  // Dynamically detect RTL
  const isRtl = typeof document !== "undefined" && document.documentElement.dir === "rtl"

  return (
    <ListBox
      items={items}
      emptyState={
        <div className="flex items-center justify-center gap-2 py-6 text-center text-sm text-slate-500 dark:text-neutral-400">
          {loading && <Loader2 className="size-3.5 animate-spin text-brand-500" aria-hidden="true" />}
          {loading ? searchingMessage : emptyMessage}
        </div>
      }
      className="max-h-72 overflow-y-auto p-1 outline-none"
    >
      {(item) => (
        <ListBoxItem
          key={item.id}
          id={item.id}
          textValue={item.textValue}
          isDisabled={item.isDisabled}
          dir={isRtl ? "rtl" : "ltr"}
          className={cn(
            "cursor-default rounded-[8px] px-2.5 py-2 text-sm outline-none transition-colors w-full",
            "data-[focused]:bg-slate-100 data-[focused]:text-slate-900 dark:data-[focused]:bg-neutral-800 dark:data-[focused]:text-neutral-100",
            "data-[selected]:bg-slate-100 data-[selected]:font-medium data-[selected]:text-slate-900 dark:data-[selected]:bg-neutral-800 dark:data-[selected]:text-neutral-100",
            "data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
          )}
        >
          <span className="flex items-start gap-2.5 w-full">
            {/* text-start automatically aligns text to right in RTL, left in LTR.
                Long labels wrap onto multiple lines instead of being clipped. */}
            <span className="min-w-0 flex-1 text-start whitespace-normal break-words leading-5">{item.label}</span>
            <span className="mt-0.5 flex w-5 h-5 shrink-0 items-center justify-center">
              {item.icon ? (
                item.icon
              ) : (
                <Check
                  className={cn(
                    "size-4",
                    item.id === selectedKey ? "opacity-100 text-brand-600 dark:text-brand-400" : "opacity-0"
                  )}
                />
              )}
            </span>
          </span>
        </ListBoxItem>
      )}
    </ListBox>
  )
}

/* ── Searchable: input trigger + popover listbox ───────────────── */
function SearchableCombobox({
  id, items, selectedKey, selected, placeholder, emptyMessage, searchingMessage, onSearch, loading,
  disabled, clearable, invalid, name, value, className, dirOverride, onSelectionChange, rest,
}) {
  const triggerRef = React.useRef(null)
  const [triggerWidth, setTriggerWidth] = React.useState(0)
  const isRtl = dirOverride ? dirOverride === 'rtl' : (typeof document !== "undefined" && document.documentElement.dir === "rtl")
  const isAsync = typeof onSearch === "function"

  React.useLayoutEffect(() => {
    if (triggerRef.current) {
      setTriggerWidth(triggerRef.current.offsetWidth)
    }
  }, [])

  // react-aria echoes the chosen label back into the input on select/blur.
  // That is not a user query, so don't turn it into a server search. The
  // echo arrives before the parent has re-rendered with the new `value`, so
  // compare against every option label rather than the (stale) `selected`.
  const handleInputChange = React.useCallback(
    (text) => {
      if (!isAsync) return
      if (items.some((item) => item.textValue === text)) return
      onSearch(text)
    },
    [isAsync, onSearch, items]
  )

  // After a pick, drop the narrowing query so the next open shows the base
  // list again (the chosen record stays listed via the caller's seeding).
  const handleSelectionChange = React.useCallback(
    (key) => {
      onSelectionChange(key)
      if (isAsync && key !== null) onSearch("")
    },
    [isAsync, onSearch, onSelectionChange]
  )

  return (
    <div className={cn("relative w-full", className)}>
      <ComboBox
        id={id}
        // Passing `items` to the ComboBox itself switches react-aria to a
        // controlled collection: no client-side filtering, the server's
        // results are shown as-is.
        items={isAsync ? items : undefined}
        onInputChange={isAsync ? handleInputChange : undefined}
        selectedKey={selectedKey}
        onSelectionChange={handleSelectionChange}
        isDisabled={disabled}
        isInvalid={invalid}
        allowsEmptyCollection
        shouldFocusWrap
        menuTrigger="input"
        className="w-full"
        {...rest}
      >
        <Group
          ref={triggerRef}
          dir={isRtl ? "rtl" : "ltr"}
          className={cn(
            "relative flex h-10 w-full items-center justify-between rounded-[11px] border border-slate-300 bg-white px-3.5 shadow-sm transition outline-none",
            "hover:border-slate-400 hover:bg-slate-50",
            "focus-within:border-brand-500 focus-within:bg-white focus-within:ring-1 focus-within:ring-brand-400/25",
            "dark:border-neutral-700 dark:bg-[#1f1f1f]",
            "dark:hover:border-neutral-600 dark:hover:bg-neutral-800",
            "dark:focus-within:border-brand-500 dark:focus-within:bg-[#1f1f1f] dark:focus-within:ring-brand-400/25",
            "[&:has([data-invalid])]:border-rose-400 [&:has([data-invalid])]:ring-1 [&:has([data-invalid])]:ring-rose-300/40",
            "dark:[&:has([data-invalid])]:border-rose-500/70 dark:[&:has([data-invalid])]:ring-rose-500/30"
          )}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <Input
              placeholder={selected ? selected.label : placeholder}
              title={selected ? String(selected.label) : undefined}
              className={cn(
                // pe-8 (padding-inline-end) to push text away from the chevron
                "w-full bg-transparent border-none text-sm text-slate-800 outline-none !ring-0 !shadow-none appearance-none text-start pe-8",
                "placeholder:text-slate-500",
                "dark:text-neutral-200 dark:placeholder:text-neutral-500"
              )}
              style={{ boxShadow: 'none' }}
              // dir="auto" is removed so it strictly follows the parent's RTL/LTR direction
            />
            {selected?.icon && (
              <span className="shrink-0 flex w-5 h-5 items-center justify-center">
                {selected.icon}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {clearable && selected && !disabled && (
              <AriaButton
                type="button"
                aria-label={`Clear ${selected.label}`}
                className="rounded-sm p-0.5 text-slate-400 hover:text-slate-600 dark:text-neutral-500 dark:hover:text-neutral-300"
                onPress={() => onSelectionChange(null)}
              >
                <X className="size-3.5" />
              </AriaButton>
            )}
            <AriaButton
              type="button"
              className="p-0.5 text-slate-400 hover:text-slate-600 dark:text-neutral-500 dark:hover:text-neutral-300"
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin text-brand-500" data-testid="combobox-loading" />
              ) : (
                <ChevronDown className="size-4" />
              )}
            </AriaButton>
          </div>
        </Group>

        <Popover
          className="z-50 max-w-[min(32rem,calc(100vw-2rem))] overflow-hidden rounded-[11px] border border-slate-200 bg-white shadow-md dark:border-neutral-700 dark:bg-neutral-900"
          style={{ minWidth: triggerWidth || undefined }}
          placement="bottom start"
        >
          <PopoverList
            items={items}
            selectedKey={selectedKey}
            emptyMessage={emptyMessage}
            loading={loading}
            searchingMessage={searchingMessage}
          />
        </Popover>
      </ComboBox>
      {name && (
        <input type="hidden" name={name} value={value ?? ""} readOnly />
      )}
    </div>
  )
}

/* ── Non-searchable: button trigger + popover listbox ──────────── */
function NonSearchableCombobox({
  id, items, selectedKey, selected, placeholder, emptyMessage,
  disabled, clearable, invalid, name, value, className, dirOverride, onSelectionChange, rest,
}) {
  const triggerRef = React.useRef(null)
  const [triggerWidth, setTriggerWidth] = React.useState(0)
  const isRtl = dirOverride ? dirOverride === 'rtl' : (typeof document !== "undefined" && document.documentElement.dir === "rtl")

  React.useLayoutEffect(() => {
    if (triggerRef.current) {
      setTriggerWidth(triggerRef.current.offsetWidth)
    }
  }, [])

  return (
    <div className={cn("relative w-full", className)}>
      <Select
        id={id}
        selectedKey={selectedKey}
        onSelectionChange={onSelectionChange}
        isDisabled={disabled}
        isInvalid={invalid}
        placeholder={placeholder}
        className="w-full"
        {...rest}
      >
        <AriaButton
          ref={triggerRef}
          type="button"
          dir={isRtl ? "rtl" : "ltr"}
          title={selected ? String(selected.label) : undefined}
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-[11px] border border-slate-300 bg-white px-3.5 text-sm shadow-sm transition",
            "hover:border-slate-400 hover:bg-slate-50",
            "focus:border-brand-500 focus:bg-white focus:outline-none focus-visible:ring-1 focus-visible:ring-brand-400/25",
            "dark:border-neutral-700 dark:bg-[#1f1f1f] dark:text-neutral-200",
            "dark:hover:border-neutral-600 dark:hover:bg-neutral-800",
            "dark:focus:border-brand-500 dark:focus:bg-[#1f1f1f] dark:focus-visible:ring-brand-400/25",
            !selected && "text-slate-500 dark:text-neutral-500",
            invalid && "border-rose-400 ring-1 ring-rose-300/40 dark:border-rose-500/70 dark:ring-rose-500/30"
          )}
        >
          {/* pe-8 to the text container to push it away from the chevron */}
          <span className="flex items-center gap-2.5 truncate pe-8">
            <span className="truncate">{selected ? selected.label : placeholder}</span>
            {selected?.icon && (
              <span className="shrink-0 flex w-5 h-5 items-center justify-center">
                {selected.icon}
              </span>
            )}
          </span>

          <span className="flex shrink-0 items-center gap-1">
            {clearable && selected && !disabled && (
              <AriaButton
                type="button"
                aria-label={`Clear ${selected.label}`}
                className="rounded-sm p-0.5 text-slate-400 hover:text-slate-600 dark:text-neutral-500 dark:hover:text-neutral-300"
                onPress={(e) => {
                  e.continuePropagation()
                  onSelectionChange(null)
                }}
              >
                <X className="size-3.5" />
              </AriaButton>
            )}
            <ChevronDown className="size-4 shrink-0 opacity-50" />
          </span>
        </AriaButton>

        <Popover
          className="z-50 max-w-[min(32rem,calc(100vw-2rem))] overflow-hidden rounded-[11px] border border-slate-200 bg-white shadow-md dark:border-neutral-700 dark:bg-neutral-900"
          style={{ minWidth: triggerWidth || undefined }}
          placement="bottom start"
        >
          <PopoverList items={items} selectedKey={selectedKey} emptyMessage={emptyMessage} />
        </Popover>
      </Select>
      {name && (
        <input type="hidden" name={name} value={value ?? ""} readOnly />
      )}
    </div>
  )
}

export { Combobox }
