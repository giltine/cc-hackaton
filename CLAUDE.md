# Code Patterns

## Error Handling

### Async Operations
✅ **DO:** Use safeAwait utility
```typescript
const [data, error] = await safeAwait(someAsyncFunction());
if (error) {
  // handle error
  return;
}
// use data
```

Prefer `safeAwait` in app code and mutation handlers. For server actions calling external APIs where the error handling is self-contained, try-catch is acceptable.

❌ **DON'T:** Use try-catch blocks in app code
```typescript
try {
  const data = await someAsyncFunction();
} catch (error) {
  // ...
}
```

### Convex Mutations
✅ **DO:** Handle errors in mutation calls
```typescript
const createEvent = useMutation(api.events.mutations.create);

const [result, error] = await safeAwait(createEvent({ ... }));
if (error) {
  toast.error("Failed to create event");
  return;
}

toast.success("Event created");
router.push(`/events/${result}`);
```

### Convex Mutation Errors

✅ **DO:** Use `ConvexError` for user-facing errors
```typescript
import { ConvexError } from "convex/values";

throw new ConvexError({ code: "UNAUTHENTICATED" });
throw new ConvexError({ code: "NOT_FOUND", entity: "issue" });
throw new ConvexError({ code: "NOT_AUTHORIZED" });
```

❌ **DON'T:** Use generic `Error` for expected failure cases
```typescript
throw new Error("Not authenticated"); // unstructured, hard to handle on client
```

### Return Validators

✅ **DO:** Define `returns:` on every Convex query and mutation
```typescript
export const create = mutation({
  args: { ... },
  returns: v.id("events"),
  handler: async (ctx, args) => {
    // ...
    return eventId;
  },
});
```

❌ **DON'T:** Omit return validators
```typescript
export const create = mutation({
  args: { ... },
  // missing returns: — no runtime validation of output
  handler: async (ctx, args) => { ... },
});
```

## Auth & Security Boundaries

CC's Convex queries and actions are currently **public by design**. The `NEXT_PUBLIC_CONVEX_URL` is public by definition, and any caller who discovers it can invoke any exported query/action directly over WebSocket. While we are in the move-fast phase, we accept this and enforce auth at the route layer:

- **User-facing boundary:** Keycloak protects the Next.js routes under `/in/*`. Browser users can only reach Convex through those authenticated pages.
- **Stampas-facing boundary:** The HTTP routes under `/api/stampas/*` are gated by a shared secret at the HTTP layer (see cc #27). This boundary does not rely on Convex function-level auth.
- **Tokens and secrets stay server-side.** Never return Dokploy tokens, Forgejo tokens, shared secrets, or anything equivalent from a Convex query/action. Target names, IDs, and structural metadata are acceptable; bearer material is not.

When adding a new Convex query/action, keep the exposed-data sensitivity bar in mind:
- No tokens or credentials
- No cross-tenant data
- No secrets

Use `ConvexError({ code: "UNAUTHENTICATED" })` / `"NOT_AUTHORIZED"` for the cases that *are* gated (see PR #198 for the error convention). A full audit and rollout of a shared `requireAuth(ctx)` helper across all Convex files is deferred to #205 — do not introduce ad-hoc auth checks in isolated files ahead of that rollout.

## Component Patterns

### Client vs Server Components

#### Page Entry Points (App Router)

✅ **DO:** Always use server components as the entry point in `/app` routes
```typescript
// app/events/page.tsx (Server Component - NO "use client")
import { EventList } from "@/lib/components/features/events";

export default function EventsPage() {
  return (
    <div>
      <h1>Events</h1>
      <EventList /> {/* Client component with real-time data */}
    </div>
  );
}
```

❌ **DON'T:** Make page.tsx files client components
```typescript
// app/events/page.tsx
"use client"; // ❌ NEVER do this

export default function EventsPage() {
  // ...
}
```

**Why?** Server components as entry points allow:
- Better performance (less JavaScript shipped to client)
- Server-side optimizations and caching
- Ability to import client components as children
- Cleaner separation of concerns

#### Client Components for Interactivity

✅ **DO:** Use client components for interactive features and Convex queries
```typescript
// lib/components/features/events/EventList.tsx
"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export function EventList() {
  const events = useQuery(api.events.queries.list);
  
  if (events === undefined) return <Skeleton />;
  
  return <div>{/* render events */}</div>;
}
```

Client components are needed for:
- Convex `useQuery()` and `useMutation()` hooks
- React hooks (`useState`, `useEffect`, etc.)
- Event handlers (`onClick`, `onChange`, etc.)
- Browser APIs (`window`, `document`, etc.)
- Context consumers that use hooks

#### Composition Pattern

✅ **DO:** Compose server and client components together
```typescript
// app/events/page.tsx (Server Component)
import { PageHeader } from "@/lib/components/layout";
import { EventFilters, EventList } from "@/lib/components/features/events";

export default function EventsPage() {
  return (
    <div>
      <PageHeader 
        title="Events" 
        description="Browse upcoming events"
      />
      <EventFilters /> {/* Client component for interactivity */}
      <EventList />    {/* Client component for real-time data */}
    </div>
  );
}
```


### Component Naming

✅ **DO:** Use explicit domain prefixes
```typescript
// Layout components
KmnSidebar, KmnSidebarHeader, KmnHeader, KmnFooter

// Feature components
EventForm, EventListTable, VenueCard, CategorySettings
```

❌ **DON'T:** Use generic names without context
```typescript
// Too generic
Sidebar, Guard, Settings, Form, Table
```

### Component Organization

✅ **DO:** Export through index.ts files
```typescript
// lib/components/features/events/index.ts
export { EventForm } from "./EventForm";
export { EventList } from "./EventList";
export { EventCard } from "./EventCard";

// Usage
import { EventForm, EventList } from "@/lib/components";
```

✅ **DO:** Break large forms into sections
```typescript
// lib/components/features/events/form/
EventForm.tsx                        // Main orchestrator
EventFormTitleAndDescription.tsx     // Section component
EventFormDateAndTime.tsx             // Section component
EventFormLocation.tsx                // Section component
```

## Form Patterns

### Form Layout with CSS Grid

All forms use a 2-column CSS grid as the top-level layout. Fields span columns via `col-span-*` and use container-query breakpoints (e.g. `@2xl/main:col-span-1`) to collapse to full width on narrow viewports.

✅ **DO:** Use `grid grid-cols-2 gap-6` on the `<form>` element
```typescript
<form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-2 gap-6">
  {/* Full-width field */}
  <Field className="col-span-2">
    <FieldLabel>Name</FieldLabel>
    <Input {...field} />
  </Field>

  {/* Side-by-side fields that stack on small containers */}
  <Field className="col-span-2 @2xl/main:col-span-1">
    <FieldLabel>Image</FieldLabel>
    <ImageUpload ... />
  </Field>
  <Field className="col-span-2 @2xl/main:col-span-1">
    <FieldLabel>Category</FieldLabel>
    <Select ... />
  </Field>

  {/* Tabs and other wide sections span full width */}
  <Tabs className="col-span-2">...</Tabs>

  {/* Submit row always full width, right-aligned */}
  <div className="col-span-2 flex justify-end">
    <Button type="submit">Save</Button>
  </div>
</form>
```

❌ **DON'T:** Use flex-based vertical stacking for form layout
```typescript
<form className="flex flex-col gap-6">
  {/* No grid = no easy side-by-side placement */}
</form>
```

### Form Setup with React Hook Form + Zod

✅ **DO:** Define Zod schema in `/lib/validation/`
```typescript
// lib/validation/events.ts
import { z } from "zod";

export const eventSchema = z.object({
  categoryId: z.string().min(1, "Category is required"),
  startDate: z.string(),
  isDraft: z.boolean(),
  translations: z.array(z.object({
    language: z.enum(["lt", "en"]),
    title: z.string().min(1, "Title is required"),
    slug: z.string().min(1, "Slug is required"),
  })),
});

export type EventFormData = z.infer<typeof eventSchema>;
```

### Form Components: Field + Controller

Use shadcn `Field` components for layout/styling and react-hook-form `Controller` to wire up form state. There is no `Form` wrapper component — use a plain `<form>` with `form.handleSubmit`.

✅ **DO:** Use `Controller` + `Field` for each form field
```typescript
"use client";

import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { eventSchema, type EventFormData } from "@/lib/validation";
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldError,
} from "@/lib/components/shadcn/field";
import { Input } from "@/lib/components/shadcn/input";

export function EventForm() {
  const form = useForm<EventFormData>({
    resolver: zodResolver(eventSchema),
    defaultValues: { title: "", isDraft: false },
  });

  const createEvent = useMutation(api.events.mutations.create);

  const onSubmit = async (data: EventFormData) => {
    const [, error] = await safeAwait(createEvent({ ...data }));
    if (error) { toast.error("Failed"); return; }
    toast.success("Created");
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
      <FieldGroup>
        <Controller
          name="title"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={field.name}>Title</FieldLabel>
              <Input
                {...field}
                id={field.name}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.invalid && (
                <FieldError errors={[fieldState.error]} />
              )}
            </Field>
          )}
        />
      </FieldGroup>

      <Button type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Saving..." : "Save"}
      </Button>
    </form>
  );
}
```

### Controller with Non-Native Controls (Select, LexicalEditor)

For controls that don't behave like native inputs, use `Controller` and wire `field.onChange` to the control's change callback.

✅ **DO:** Use `onValueChange={field.onChange}` for Select
```typescript
<Controller
  name="priority"
  control={form.control}
  render={({ field, fieldState }) => (
    <Field data-invalid={fieldState.invalid}>
      <FieldLabel>{issues("priority")}</FieldLabel>
      <Select
        name={field.name}
        value={field.value}
        onValueChange={field.onChange}
      >
        <SelectTrigger aria-invalid={fieldState.invalid}>
          <SelectValue>
            {field.value === "low"
              ? issues("low")
              : field.value === "medium"
                ? issues("medium")
                : issues("high")}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value="low">{issues("low")}</SelectItem>
            <SelectItem value="medium">{issues("medium")}</SelectItem>
            <SelectItem value="high">{issues("high")}</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
      {fieldState.invalid && (
        <FieldError errors={[fieldState.error]} />
      )}
    </Field>
  )}
/>
```

**⚠️ SelectValue must always receive translated text as children.** `SelectContent` is not mounted when the dropdown is closed, so `<SelectValue />` without children cannot read the display text from `SelectItem` — it will show the raw `value` string (e.g. `"low"`) or a translation key instead of the translated label. Always pass the current translated label as children:

```typescript
// ✅ Correct — translated text always visible
<SelectValue>{translatedLabel}</SelectValue>

// ❌ Wrong — shows raw value or key when dropdown is closed
<SelectValue />
```

✅ **DO:** Use `onChange={field.onChange}` for custom editors
```typescript
<Controller
  name="description"
  control={form.control}
  render={({ field, fieldState }) => (
    <Field data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor="description">Description</FieldLabel>
      <LexicalEditor
        content={field.value}
        namespace="event-form"
        onChange={field.onChange}
      />
      {fieldState.invalid && (
        <FieldError errors={[fieldState.error]} />
      )}
    </Field>
  )}
/>
```

### Splitting Forms into Parent + Child

✅ **DO:** Pass `UseFormReturn` to child components for large forms
```typescript
// Parent: creates form, handles submission
const form = useForm<IssueFormData>({
  resolver: zodResolver(issueFormSchema),
});

<form onSubmit={form.handleSubmit(onSubmit)}>
  <IssueDetailsForm form={form} />
  <Button type="submit">Save</Button>
</form>

// Child: receives form, renders fields
interface IssueDetailsFormProps {
  form: UseFormReturn<IssueFormData>;
}

export function IssueDetailsForm({ form }: IssueDetailsFormProps) {
  return (
    <FieldGroup>
      <Controller name="title" control={form.control} render={...} />
      <Controller name="priority" control={form.control} render={...} />
    </FieldGroup>
  );
}
```

❌ **DON'T:** Use the old shadcn `Form`/`FormField`/`FormItem`/`FormLabel`/`FormMessage` wrapper
```typescript
// This pattern is deprecated — use Controller + Field instead
<Form {...form}>
  <FormField
    control={form.control}
    name="title"
    render={({ field }) => (
      <FormItem>
        <FormLabel>Title</FormLabel>
        <FormControl><Input {...field} /></FormControl>
        <FormMessage />
      </FormItem>
    )}
  />
</Form>
```

## State Management Patterns

### URL State for Filters and Search

✅ **DO:** Store UI state in URL params
```typescript
"use client";

import { useSearchParams, useRouter } from "next/navigation";

export function EventFilters() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentFilter = searchParams.get("filter") || "all";

  const updateFilter = (filter: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("filter", filter);
    router.replace(`?${params.toString()}`);
  };

  return (
    <Tabs value={currentFilter} onValueChange={updateFilter}>
      <TabsList>
        <TabsTrigger value="all">All</TabsTrigger>
        <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
        <TabsTrigger value="draft">Drafts</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
```

✅ **DO:** Use URL params in queries
```typescript
export function EventList() {
  const searchParams = useSearchParams();
  const filter = searchParams.get("filter") || "all";
  const query = searchParams.get("query") || "";

  const events = useQuery(api.events.queries.list, { filter, query });

  // ...
}
```

### Translation Context

✅ **DO:** Use translation context for i18n
```typescript
import { useTranslation } from "@/lib/hooks/useTranslation";

export function MyComponent() {
  const { common: t, navigation, locale } = useTranslation();

  return (
    <div>
      <h2>{t("title")}</h2>
      <h1>{navigation("home")}</h1>
      <p>Current locale: {locale}</p>
    </div>
  );
}
```

## Styling Patterns

### Class Name Composition

✅ **DO:** Use `cn()` utility for conditional classes
```typescript
import { cn } from "@/lib/utils";

export function Button({ variant, className, ...props }) {
  return (
    <button
      className={cn(
        "px-4 py-2 rounded",
        variant === "primary" && "bg-blue-500 text-white",
        variant === "secondary" && "bg-gray-200 text-gray-900",
        className
      )}
      {...props}
    />
  );
}
```

### Tailwind Conventions

✅ **DO:** Use consistent spacing scale
```typescript
// Use Tailwind's scale: 1, 2, 3, 4, 6, 8, 12, 16, 20, 24
<div className="flex flex-col gap-6 p-4">
  <div className="mb-8">...</div>
</div>
```

✅ **DO:** Use `flex flex-col gap-*` for vertical spacing
- `gap` is layout-level spacing that works correctly with conditionally rendered children
- `space-y-*` uses `> * + *` margin selectors which break when children are conditionally hidden

❌ **DON'T:** Use `space-y-*`

✅ **DO:** Use `size-*` shorthand for equal width/height
```typescript
className="size-4"    // instead of "h-4 w-4"
className="size-7"    // instead of "w-7 h-7"
```

### Icon Sizing

`HugeiconsIcon` renders a plain `<svg>` element. Shadcn components (Button, Badge, DropdownMenuItem, etc.)
already size child SVGs via `[&_svg]:size-*` selectors.

✅ **DO:** Let shadcn handle icon sizing — omit both `className` and `size` prop
```typescript
<Button size="sm">
  <HugeiconsIcon icon={SomeIcon} />
  Label
</Button>
```

✅ **DO:** Use the `size` prop when outside shadcn components
```typescript
<HugeiconsIcon icon={SomeIcon} size={20} />
```

❌ **DON'T:** Add sizing classes to icons inside shadcn components
```typescript
<Button size="sm">
  <HugeiconsIcon icon={SomeIcon} className="h-4 w-4" />  // redundant
  Label
</Button>
```

## Import Patterns

### Import Order

✅ **DO:** Follow consistent import order
```typescript
// 1. React
import { useState, useEffect } from "react";

// 2. Next.js
import { useRouter } from "next/navigation";

// 3. Third-party libraries
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

// 4. Convex
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";

// 5. Local imports - types
import type { EventFormData } from "@/lib/validation";

// 6. Local imports - hooks (direct file imports)
import { useTranslation } from "@/lib/hooks/useTranslation";

// 7. Local imports - components, utils (barrel imports)
import { Button } from "@/lib/components/shadcn/button";
import { EventCard } from "@/lib/components";
import { cn } from "@/lib/utils";
```

### Path Aliases

✅ **DO:** Use `@/` alias for all imports
```typescript
import { api } from "@/convex/_generated/api";
import { Button } from "@/lib/components/shadcn/button";
import { eventSchema } from "@/lib/validation";
```

❌ **DON'T:** Use relative imports for cross-directory imports
```typescript
import { Button } from "../../../lib/components/shadcn/button";
import { eventSchema } from "../../validation/events";
```

### Import Conventions

**Barrel imports (`index.ts`):**
- `@/lib/components` — all custom components: features, layout, **and** UI primitives (Lexical, etc.). The `ui/` subfolder is internal organization, not an import boundary.
- `@/lib/utils` — simple pure helpers (`safeAwait`, `slug`, `cn`, etc.)

**Direct file imports:**
- `@/lib/components/shadcn/[component]` — generic names + multi-export files make grouping by file natural
- `@/lib/hooks/[hookName]` — e.g. `@/lib/hooks/useTranslation`. Hooks can cause issues with barrel re-exports (module evaluation, tree-shaking).
- `@/lib/actions/[action]` — server actions, same reasoning as hooks

✅ **DO:** Import custom components from the root `@/lib/components` barrel (including UI primitives like Lexical)
```typescript
import { EventCard, EventList, LexicalEditor, LexicalReader } from "@/lib/components";
```

✅ **DO:** Import shadcn components directly from their files
```typescript
import { Button } from "@/lib/components/shadcn/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from "@/lib/components/shadcn/dialog";
```

✅ **DO:** Import hooks directly from their files (not the barrel)
```typescript
import { useTranslation } from "@/lib/hooks/useTranslation";
import { useConnectionStatus } from "@/lib/hooks/useConnectionStatus";
```

✅ **DO:** Import utils from the barrel
```typescript
import { safeAwait, cn } from "@/lib/utils";
```

❌ **DON'T:** Import custom components directly from their internal paths
```typescript
import { EventCard } from "@/lib/components/features/events/EventCard";
import { LexicalEditor } from "@/lib/components/ui/lexical/LexicalEditor";
```

❌ **DON'T:** Import hooks from the barrel
```typescript
import { useTranslation } from "@/lib/hooks";
```

❌ **DON'T:** Import utils from direct file paths
```typescript
import { safeAwait } from "@/lib/utils/safeAwait";
```

❌ **DON'T:** Import shadcn components from the root barrel export
```typescript
import { Button, Dialog, DialogContent } from "@/lib/components";
```

## Type Patterns

### Convex Types

✅ **DO:** Use generated types from Convex
```typescript
import { Doc, Id } from "@/convex/_generated/dataModel";

type Event = Doc<"events">;
type EventId = Id<"events">;
```

✅ **DO:** Extend Convex types with translations
```typescript
import { Doc } from "@/convex/_generated/dataModel";

export type EventWithTranslations = Doc<"events"> & {
  translations: Doc<"eventTranslations">[];
};
```

### Form Types

✅ **DO:** Infer types from Zod schemas
```typescript
import { z } from "zod";

export const eventSchema = z.object({
  title: z.string(),
  // ...
});

export type EventFormData = z.infer<typeof eventSchema>;
```

## Loading States

### Convex Query Loading

✅ **DO:** Check for undefined before rendering
```typescript
export function EventList() {
  const events = useQuery(api.events.queries.list);

  if (events === undefined) {
    return <Skeleton />;
  }

  if (events.length === 0) {
    return <EmptyState />;
  }

  return <div>{/* render events */}</div>;
}
```

❌ **DON'T:** Show loading spinners indefinitely
```typescript
// Don't do this - will show spinner even after data loads
if (!events) return <Spinner />;
```

## Effect Rules

### No setState Inside useEffect

React 19 warns on synchronous `setState` calls inside `useEffect` bodies — they cause cascading renders.

❌ **DON'T:** Call setState synchronously inside useEffect
```typescript
useEffect(() => {
  if (open) setStaged(items);
}, [open, items]);
```

✅ **DO:** Adjust state during render (React-recommended pattern)
```typescript
const [prevOpen, setPrevOpen] = useState(open);
if (open && !prevOpen) {
  setStaged(items);
}
if (open !== prevOpen) {
  setPrevOpen(open);
}
```

✅ **DO:** Use event handlers instead of effects when possible
```typescript
const handleOpenChange = useCallback((next: boolean) => {
  if (next) setStaged(items);
  onOpenChange(next);
}, [onOpenChange, items]);
```

**When to use which:**
- **Event handler** — when the state change is triggered by a user action you control (button click, dialog callback)
- **Adjust during render** — when you need to react to a prop change from a parent you don't control
- **useEffect** — only for subscribing to external systems (WebSocket, ResizeObserver, etc.) where the callback calls setState asynchronously

## Performance Patterns

### Debouncing Search Input

✅ **DO:** Debounce search callbacks with `useDebouncedCallback` from `use-debounce`
```typescript
import { useDebouncedCallback } from "use-debounce";
import { useSearchParams, useRouter } from "next/navigation";

export function EventSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleSearch = useDebouncedCallback((term: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("query", term);
    router.replace(`?${params.toString()}`);
  }, 500);

  return (
    <Input
      defaultValue={searchParams.get("query") ?? ""}
      onChange={(e) => handleSearch(e.target.value)}
      placeholder="Search events..."
    />
  );
}
```

### Memoization

✅ **DO:** Memoize expensive computations
```typescript
import { useMemo } from "react";

export function EventStats({ events }) {
  const stats = useMemo(() => {
    return {
      total: events.length,
      upcoming: events.filter(e => new Date(e.startDate) > new Date()).length,
      draft: events.filter(e => e.isDraft).length,
    };
  }, [events]);

  return <div>{/* render stats */}</div>;
}
```

## Accessibility Patterns

✅ **DO:** Use semantic HTML and ARIA labels
```typescript
<button
  aria-label="Delete event"
  onClick={handleDelete}
>
  <TrashIcon />
</button>

<nav aria-label="Main navigation">
  <ul>...</ul>
</nav>
```

✅ **DO:** Use Field components with labels, descriptions, and validation states
```typescript
<Controller
  name="title"
  control={form.control}
  render={({ field, fieldState }) => (
    <Field data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={field.name}>Event Title</FieldLabel>
      <Input
        {...field}
        id={field.name}
        aria-invalid={fieldState.invalid}
      />
      <FieldDescription>
        The title will be displayed on the event page
      </FieldDescription>
      {fieldState.invalid && (
        <FieldError errors={[fieldState.error]} />
      )}
    </Field>
  )}
/>
```

## Adding a Custom Lexical Block

When adding a new custom block type to the Lexical editor:

1. **Node class** — `lib/components/ui/lexical/nodes/[Name]Node.tsx` extending `DecoratorNode`
   - `getType()`, `clone()`, `exportJSON()`, `importJSON()`, `createDOM()`, `decorate()`
   - Export `$create[Name]Node()` and `$is[Name]Node()` helpers
   - Add setter methods for each mutable field
2. **Component** — `lib/components/ui/lexical/nodes/[Name]Component.tsx`
   - Detect editability via `editor.isEditable()`
   - Edit mode: show controls (edit/delete), prevent navigation
   - Read-only mode: render final output (e.g. Link-styled Button)
3. **Register** — add to the `lexicalNodes` array in `lib/components/ui/lexical/nodes/index.ts`
4. **Toolbar** — add insert action to `LexicalToolbarPlugin` + `RichTextAction` enum in `lib/utils/lexical.tsx`
5. **Validator** — add to the `lexicalBlockNodeValidator` union in `convex/schemas/lexical.ts`
6. **Theme** — add class for the DOM wrapper in `lib/components/ui/lexical/theme.ts`

Reference: `ButtonBlockNode` was the first custom block implemented following this pattern.

## Localized URL Routes

Lithuanian and English routes are duplicated under `app/(public)/[locale]/`:

```
app/(public)/[locale]/(artists)/menininkai/   # Lithuanian
app/(public)/[locale]/(artists)/artists/       # English
app/(public)/[locale]/(partners)/partneriai/   # Lithuanian
app/(public)/[locale]/(partners)/partners/     # English
```

Each route group folder (e.g. `(artists)`) contains both the Lithuanian and English path segments as sibling directories sharing the same layout.

### Locale Validation

Validate the `locale` param from the URL against the `locales` array at route boundaries:

```typescript
import { isValidLocale } from "@/lib/i18n/config";

// In a layout or page that receives [locale] param
const { locale } = await params;
if (!isValidLocale(locale)) {
  notFound();
}
```

The `locales` array and `isValidLocale()` helper live in `lib/i18n/config.ts`.

## Server Action: Blur Placeholder

`lib/actions/generateBlur.ts` exports a server action that generates blur data URLs for media assets stored in Convex. Used to create placeholder images for progressive loading.

```typescript
import { generateBlurAction } from "@/lib/actions/generateBlur";

const blurDataUrl = await generateBlurAction(storageId);
```

## Package manager

Use bun / bunx instead of npm / npx
