import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { redirect, Form, useActionData, useLoaderData } from "react-router";

import { login } from "../../shopify.server";
import { loginErrorMessage } from "./error.server";

import styles from "./styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const errors = loginErrorMessage(await login(request));

  return { errors };
};

export default function App() {
  const { showForm } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const errors = actionData?.errors;

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>ShopAway Multichannel Operations</h1>
        <p className={styles.text}>
          Unified dashboard to track sales, sync catalog inventory, and automate real-time low stock alerts across all your store channels.
        </p>
        {showForm && (
          <Form className={styles.form} method="post">
            <label className={styles.label}>
              <span>Shop domain</span>
              <input className={styles.input} type="text" name="shop" />
              <span>{errors?.shop ?? "e.g: my-shop-domain.myshopify.com"}</span>
            </label>
            <button className={styles.button} type="submit">
              Log in
            </button>
          </Form>
        )}
        <ul className={styles.list}>
          <li>
            <strong>Multichannel Sales Analytics</strong>. Monitor all-time revenue and 7-day sales performance across Shopify, Amazon, eBay, and more.
          </li>
          <li>
            <strong>Real-Time Low Stock Alerts</strong>. Automated webhook triggers and instant email notifications when inventory drops below custom thresholds.
          </li>
          <li>
            <strong>Centralized Inventory & Order Control</strong>. View variant-level stock across locations and manage order fulfillments in one place.
          </li>
        </ul>
      </div>
    </div>
  );
}
