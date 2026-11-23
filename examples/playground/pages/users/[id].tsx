import { readFile } from "node:fs/promises";
import { redirect, render } from "crossbuck";
import { useState } from "react";
import { MainLayout } from "../../layouts/main";

const loadGreeting = async () => (await readFile(new URL(import.meta.url), "utf8")).length;

export const GET = async ({ params }: { params: Record<string, string> }) => {
  if (params.id === "me") {
    return redirect("/users/1", 302);
  }
  return render(UserPage, { id: params.id ?? "", sourceLength: await loadGreeting() }, { layout: MainLayout });
};

const UserPage = ({ id, sourceLength }: { id: string; sourceLength: number }) => {
  const [count, setCount] = useState(0);
  return (
    <>
      <h1>User {id}</h1>
      <p>source length: {sourceLength}</p>
      <button type="button" onClick={() => setCount(count + 1)}>
        count: {count}
      </button>
    </>
  );
};
