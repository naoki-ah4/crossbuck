import { useState } from "react";
import { render } from "crossbuck";

export const GET = () => render(CounterPage, {});

const CounterPage = () => {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>{count}</button>;
};
