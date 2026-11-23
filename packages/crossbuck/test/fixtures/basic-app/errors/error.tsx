import { render, type ErrorHandlerContext } from "crossbuck";
import { serverOnlyMarker } from "../lib/users";

export const GET = ({ status }: ErrorHandlerContext) => render(ErrorPage, { status, marker: serverOnlyMarker.length });

const ErrorPage = ({ status }: { status: number; marker: number }) => <h1>error {status}</h1>;
