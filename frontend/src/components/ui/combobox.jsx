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
 * Option shape: { value, label, icon?, disabled? }
 * — value stays a string so ids from the API (numbers) must be String()'d
 *   by the caller when building options.
 * — icon is an optional React element (e.g. <Circle className="..." />) that
 *   renders before the label in both the trigger and the dropdown list.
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
  invalid = false,
  searchable = true,
  name,
  id,
  className,
  ...rest
}) {
  const [open, setOpen] = React.useState(false)
  const commandRef = React.useRef(null)
  const selected = options.find((o) => String(o.value) === String(value))

  const handleSelect = (currentValue) => {
    const hit = options.find(
      (o) => String(o.value).toLowerCase() === String(currentValue).toLowerCase()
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
            <span className="flex items-center gap-2 truncate">
              {selected?.icon && <span className="shrink-0">{selected.icon}</span>}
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
          onOpenAutoFocus={(e) => {
            // No input to receive focus when searchable is off — put focus on the
            // cmdk root itself so its ArrowUp/ArrowDown/Enter handler gets the keys.
            if (!searchable) {
              e.preventDefault()
              commandRef.current?.focus()
            }
            // searchable: let Radix auto-focus the CommandInput (default behavior);
            // keydowns on the input bubble to the cmdk root, so arrows work there too.
          }}
        >
          <Command ref={commandRef}>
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
                    {option.icon && <span className="mr-1 shrink-0">{option.icon}</span>}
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
