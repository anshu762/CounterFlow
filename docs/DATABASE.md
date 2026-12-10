# Database rules

- Single café: there is no tenant_id. `cafe_settings` always has exactly one row.
- Migrations live ONLY in `database/migrations/`. Never edit a migration that has been applied; add a new one.
- Additive changes only (new tables/columns). Renames or drops need a two-step migration across releases.
- `business_date` is computed in Asia/Kolkata by the app and passed in. Never use the server clock.
- Bill and token numbers come only from `next_bill_no()` / `next_token_no(date)`, inside the order transaction.
- Prices are stored WITHOUT GST unless `cafe_settings.prices_include_gst` is true.
- Items with sizes use `menu_item_variants`; `menu_items.price` is the lowest variant price.
- Veg and non-veg versions of one dish are separate items so `is_veg` stays correct.
- Menu seed: `database/seeds/menu-data.cjs`. `npm run db:menu:check` validates it, `npm run db:menu:seed` inserts it
  (re-runnable, never overwrites edits). Images: `npm run db:menu:images` (Pexels, needs PEXELS_API_KEY).
- Pexels photos need the credit shown in the customer app (`image_credit`). Own uploads replace them.
- `npm run db:verify` checks the schema and constraints and rolls back everything it creates.

## Analytics summary tables (Phase 5)

Four derived tables hold the numbers the Analytics page reads. They are rebuilt from the source
tables at any time, so they are safe to empty or recompute. Every day is an IST calendar day.

| Table                  | One row per                 | Notes                                                          |
| ---------------------- | --------------------------- | -------------------------------------------------------------- |
| `daily_sales_summary`  | IST day                     | Zero-filled. App and walk-in revenue, counts, items, peak hour |
| `hourly_sales_summary` | IST day and hour with sales | Walk-in bills saved without a time are not placed on the clock |
| `item_sales_summary`   | IST day and item            | App and walk-in lines merge by menu item, else by name         |
| `feedback_summary`     | IST day and feedback topic  | **Online orders only**: walk-in bills carry no rating          |

What counts:

- App orders count only when `completed` (cancelled and in-progress orders do not). The
  Overview "today" tile counts every non-cancelled order, so Analytics "today" can be lower.
- Walk-in bills count once they are saved (saving is the confirmation) and leave the numbers
  when deleted.

How they are kept fresh, inside the API process:

- Nightly at 00:10 IST over a rolling 35 day window (picks up late edits and deletions).
- A catch-up shortly after the API starts, because the free Render plan sleeps and can miss a night.
- **Refresh** on the page (last 7 days) for staff and the owner; **Recompute** (any range) for the owner.
- Set `ANALYTICS_JOBS_ENABLED=false` to switch the scheduled jobs off. Manual refresh still works.

Checks: `npm run db:analytics:verify` (rolled back), `npm run analytics:recompute` (dev), and the
demo data commands `npm run db:analytics:demo` / `npm run db:analytics:demo:remove`.
