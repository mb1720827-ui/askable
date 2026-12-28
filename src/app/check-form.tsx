"use client";

import Form from "next/form";
import { useFormStatus } from "react-dom";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button className="btn-main shrink-0" disabled={pending}>
      {pending ? "Checking" : "Check site"}
    </button>
  );
}

export function CheckForm({ site }: { site: string }) {
  return (
    <Form action="/" key={site}>
      <label htmlFor="site" className="font-semibold">
        Website address
      </label>
      <div className="mt-1.5 flex flex-wrap gap-3">
        {/* Not type="url": browsers would refuse "example.com" without https:// */}
        <input
          id="site"
          name="site"
          required
          defaultValue={site}
          inputMode="url"
          autoComplete="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={2000}
          placeholder="yourbusiness.com"
          className="field mt-0 w-auto flex-[1_1_14rem]"
        />
        <Submit />
      </div>
    </Form>
  );
}
