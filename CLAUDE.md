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

❌ **DON'T:** Use try-catch blocks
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
// Admin components
AdminSidebar, AdminLayoutGuard, AdminSettings

// Operator components
OpSidebar, OpLayoutGuard, OpProvider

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

✅ **DO:** Use schema in form component
```typescript
"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { eventSchema, type EventFormData } from "@/lib/validation";

export function EventForm() {
  const form = useForm<EventFormData>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      isDraft: false,
      translations: [
        { language: "lt", title: "", slug: "" },
        { language: "en", title: "", slug: "" },
      ],
    },
  });

  const onSubmit = async (data: EventFormData) => {
    // handle submission
  };

  return <Form {...form}>...</Form>;
}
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

### Context Usage

✅ **DO:** Use domain contexts for shared state
```typescript
import { useOpContext, useCurrentOperator, useCurrentUser } from "@/lib/hooks";

export function MyComponent() {
  // Access full context
  const { currentUser, currentOperator, operators } = useOpContext();
  
  // Or use specific hooks (throws if not found)
  const operator = useCurrentOperator();
  const user = useCurrentUser();

  // ...
}
```

✅ **DO:** Use translation context for i18n
```typescript
import { useTranslation } from "@/lib/hooks";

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
<div className="p-4 space-y-6">
  <div className="mb-8">...</div>
</div>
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

// 6. Local imports - components, hooks, utils
import { Button } from "@/lib/components/shadcn/button";
import { useTranslation } from "@/lib/hooks";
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

### Component Import Conventions

✅ **DO:** Import custom components from the root `@/lib/components` (via index.ts barrel exports)
```typescript
// All custom components are exported through index.ts files
import { EventCard, EventList, EventForm, VenueCard, VenueList, AdminSidebar, OpSidebar } from "@/lib/components";
```

**Why?** Our custom components:
- Follow one-component-per-file pattern
- Have descriptive, domain-specific names (EventCard, VenueList, etc.)
- Are exported through index.ts barrel files
- Form a flat "pool" of components that can be imported from one place

✅ **DO:** Import shadcn components directly from their files
```typescript
// Shadcn components have multiple related components per file
import { Button } from "@/lib/components/shadcn/button";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle 
} from "@/lib/components/shadcn/dialog";
import { 
  Form, 
  FormField, 
  FormItem, 
  FormLabel 
} from "@/lib/components/shadcn/form";
```

**Why?** Shadcn components:
- Often contain multiple related components in one file (Dialog, DialogContent, DialogHeader, etc.)
- Direct imports naturally group related components together
- Make it clear which UI primitives are being used

❌ **DON'T:** Import custom components directly from their feature folders
```typescript
// Don't do this - bypass the index.ts barrel exports
import { EventCard } from "@/lib/components/features/events/EventCard";
import { VenueCard } from "@/lib/components/features/venues/VenueCard";
import { AdminSidebar } from "@/lib/components/layout/admin/AdminSidebar";
```

❌ **DON'T:** Import shadcn components from the root barrel export
```typescript
// Don't do this - loses the grouping benefit
import { Button, Dialog, DialogContent, Form, FormField } from "@/lib/components";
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

## Performance Patterns

### Debouncing Search Input

✅ **DO:** Debounce search queries
```typescript
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";

export function EventSearch() {
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 300);

  const events = useQuery(api.events.queries.search, {
    query: debouncedSearch,
  });

  return (
    <Input
      value={searchInput}
      onChange={(e) => setSearchInput(e.target.value)}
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

✅ **DO:** Use form labels and descriptions
```typescript
<FormField
  control={form.control}
  name="title"
  render={({ field }) => (
    <FormItem>
      <FormLabel>Event Title</FormLabel>
      <FormControl>
        <Input {...field} />
      </FormControl>
      <FormDescription>
        The title will be displayed on the event page
      </FormDescription>
      <FormMessage />
    </FormItem>
  )}
/>
```

## Package manager

Use bun / bunx instead of npm / npx
