import { render, type HandlerContext, type Layout } from "crossbuck";
import type { ReactNode } from "react";
import { MainLayout } from "../layouts/main";

const PlainLayout = ({ children }: { children: ReactNode }) => <div>{children}</div>;

export const include = [MainLayout, PlainLayout];

const chooseLayout = (request: Request): Layout =>
  new URL(request.url).searchParams.has("plain") ? PlainLayout : MainLayout;

export const GET = ({ request }: HandlerContext) => render(ChosenLayoutPage, {}, { layout: chooseLayout(request) });

const ChosenLayoutPage = () => <h1>chosen layout</h1>;
