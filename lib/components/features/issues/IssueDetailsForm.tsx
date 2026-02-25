"use client";

import { UseFormReturn } from "react-hook-form";
import { IssueFormData } from "@/lib/validation";
import type { LexicalContent } from "@/lib/validation";
import { useTranslation } from "@/lib/hooks";

import {
  FormControl,
  FormField,
  FormItem,
  FormMessage,
  FormLabel,
} from "@/lib/components/shadcn/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/lib/components/shadcn/select";
import { Input } from "@/lib/components/shadcn/input";
import { LexicalEditor } from "@/lib/components";

interface IssueDetailsFormProps {
  form: UseFormReturn<IssueFormData>;
  editorKey: number;
  readOnlyContent?: boolean;
}

export function IssueDetailsForm({
  form,
  editorKey,
  readOnlyContent,
}: IssueDetailsFormProps) {
  const { issues: t } = useTranslation();

  return (
    <div className="space-y-4">
      {/* Title */}
      <FormField
        control={form.control}
        name="title"
        render={({ field }) => (
          <FormItem>
            <FormLabel required>{t("title")}</FormLabel>
            <FormControl>
              <Input
                {...field}
                placeholder={t("titlePlaceholder")}
                readOnly={readOnlyContent}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {/* Description */}
      <FormField
        control={form.control}
        name="description"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t("description")}</FormLabel>
            <FormControl>
              <LexicalEditor
                key={editorKey}
                content={field.value as LexicalContent}
                onChange={(value) => field.onChange(value as LexicalContent)}
                namespace="issue-description"
                placeholder={t("descriptionPlaceholder")}
                className="min-h-32"
                editable={!readOnlyContent}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {/* Priority */}
      <FormField
        control={form.control}
        name="priority"
        render={({ field }) => (
          <FormItem>
            <FormLabel required>{t("priority")}</FormLabel>
            <Select
              onValueChange={field.onChange}
              defaultValue={field.value}
              value={field.value}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder={t("selectPriority")}>
                    {field.value
                      ? t(field.value as "low" | "medium" | "high")
                      : t("selectPriority")}
                  </SelectValue>
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="low">{t("low")}</SelectItem>
                <SelectItem value="medium">{t("medium")}</SelectItem>
                <SelectItem value="high">{t("high")}</SelectItem>
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}
