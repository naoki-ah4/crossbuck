import { redirect, render } from "crossbuck";
import { findUserName } from "../../lib/users";
import { MainLayout } from "../../layouts/main";

export const GET = async ({ params }: { params: Record<string, string> }) => {
  if (params.id === "me") {
    return redirect("/users/1");
  }
  return render(UserPage, { name: await findUserName(params.id ?? "") }, { layout: MainLayout });
};

const UserPage = ({ name }: { name: string }) => <h1>user {name}</h1>;
