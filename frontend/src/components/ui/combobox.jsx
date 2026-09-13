import * as React from "react"
import { Check, ChevronsUpDown, X } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"

/**
 * Option shape: { value, label, disabled? } — value stays a string so ids
 * from the API (numbers) must be String()'d by the caller when building
 * options, and converted back on save if needed.
 */
function Combobox({
  options = [],
  value,
  onChange,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyMessage = "No results found.",
  disabled = false,
  clearable = false,
  /** Red border on the trigger — set from the page's fieldErrors so required
   * comboboxes can mirror the native `:invalid` look of `.input` fields. */
  invalid = false,
  /** Show the search input inside the panel. Keep it on for long lists
   * (departments, students); turn it off for short ones (degrees, statuses)
   * where the search box is just clutter. */
  searchable = true,
  name,
  id,
  className,
  ...rest
}) {
  const [open, setOpen] = React.useState(false)
  const selected = options.find((o) => String(o.value) === String(value))

  const handleSelect = (currentValue) => {
    // cmdk returns value.toLowerCase() by default; match against the real
    // option values so ids like "12" don't get lowercased on compare.
    const hit = options.find(
      (o) => String(o.value).toLowerCase() === String(currentValue)
    )
    if (!hit) return
    const isSame = String(hit.value) === String(value)
    const next = isSame ? "" : String(hit.value)
    onChange?.(next)
    setOpen(false)
  }

  return (
    <div className="relative w-full">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-haspopup="listbox"
            disabled={disabled}
            className={cn(
              "h-9 w-full justify-between px-3 font-normal shadow-sm",
              !selected && "text-muted-foreground",
              invalid && "border-rose-400 ring-1 ring-rose-300/40 dark:border-rose-500/70 dark:ring-rose-500/30",
              className
            )}
            aria-invalid={invalid || undefined}
            {...rest}
          >
            <span className="truncate">
              {selected ? selected.label : placeholder}
            </span>
            <span className="flex items-center gap-1">
              {clearable && selected && !disabled && (
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label={`Clear ${selected.label}`}
                  className="rounded-sm p-0.5 hover:bg-muted-foreground/20"
                  onClick={(e) => {
                    e.stopPropagation()
                    e.preventDefault()
                    onChange?.("")
                    // keep the popover open while clearing
                  }}
                >
                  <X className="size-3.5" />
                </span>
              )}
              <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-(--radix-popover-trigger-width) p-0"
          align="start"
        >
          <Command>
            {searchable && <CommandInput placeholder={searchPlaceholder} />}
            <CommandList>
              <CommandEmpty>{emptyMessage}</CommandEmpty>
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem
                    key={String(option.value)}
                    value={String(option.value)}
                    disabled={option.disabled}
                    onSelect={() => handleSelect(String(option.value))}
                    className="cursor-pointer"
                  >
                    <Check
                      className={cn(
                        "mr-2 size-4",
                        String(option.value) === String(value)
                          ? "opacity-100"
                          : "opacity-0"
                      )}
                    />
                    {option.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {name && (
        <input type="hidden" name={name} value={value ?? ""} readOnly />
      )}
    </div>
  )
}

export { Combobox }
