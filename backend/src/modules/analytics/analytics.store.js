import { AppError } from '../../utils/errors.js';

// Only one recompute may write at a time, across processes (Render keeps the old instance
// alive for a moment during a deploy).
export const ANALYTICS_LOCK_KEY = 7050001;

const col = (rows, key) => rows.map((row) => row[key]);

async function inTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // the connection is already gone; the original error is the useful one
    }
    throw err;
  } finally {
    client.release();
  }
}

// Raw facts for the range. Only completed app orders count; a saved walk-in bill is confirmed.
async function loadSource(client, from, to) {
  const range = [from, to];
  const orders = await client.query(
    `SELECT to_char(business_date, 'YYYY-MM-DD') AS "businessDate",
            placed_at AS "placedAt",
            grand_total::float8 AS "grandTotal"
       FROM orders
      WHERE status = 'completed' AND business_date BETWEEN $1::date AND $2::date
      ORDER BY business_date, placed_at, order_id`,
    range,
  );
  const orderItems = await client.query(
    `SELECT to_char(o.business_date, 'YYYY-MM-DD') AS "businessDate",
            oi.item_id AS "itemId",
            coalesce(mi.name, oi.name) AS name,
            mc.name AS category,
            oi.quantity::int AS quantity,
            oi.line_total::float8 AS "lineTotal"
       FROM order_items oi
       JOIN orders o ON o.order_id = oi.order_id
       LEFT JOIN menu_items mi ON mi.item_id = oi.item_id
       LEFT JOIN menu_categories mc ON mc.category_id = mi.category_id
      WHERE o.status = 'completed' AND o.business_date BETWEEN $1::date AND $2::date
      ORDER BY o.business_date, oi.order_item_id`,
    range,
  );
  const walkinBills = await client.query(
    `SELECT to_char(bill_date, 'YYYY-MM-DD') AS "billDate",
            bill_time::text AS "billTime",
            grand_total::float8 AS "grandTotal"
       FROM walkin_bills
      WHERE bill_date BETWEEN $1::date AND $2::date
      ORDER BY bill_date, bill_time NULLS LAST, bill_id`,
    range,
  );
  const walkinItems = await client.query(
    `SELECT to_char(b.bill_date, 'YYYY-MM-DD') AS "billDate",
            i.name AS name,
            i.quantity::float8 AS quantity,
            i.amount::float8 AS amount
       FROM walkin_bill_items i
       JOIN walkin_bills b ON b.bill_id = i.bill_id
      WHERE b.bill_date BETWEEN $1::date AND $2::date
      ORDER BY b.bill_date, b.bill_id, i.line_no`,
    range,
  );
  const feedback = await client.query(
    `SELECT to_char(o.business_date, 'YYYY-MM-DD') AS "businessDate",
            f.rating::int AS rating,
            f.category AS category
       FROM feedback f
       JOIN orders o ON o.order_id = f.order_id
      WHERE o.status = 'completed' AND o.business_date BETWEEN $1::date AND $2::date
      ORDER BY o.business_date, f.feedback_id`,
    range,
  );
  const menuItems = await client.query(
    `SELECT mi.item_id AS "itemId", mi.name AS name, mc.name AS category
       FROM menu_items mi
       LEFT JOIN menu_categories mc ON mc.category_id = mi.category_id
      WHERE mi.deleted_at IS NULL
      ORDER BY mi.item_id`,
  );
  return {
    orders: orders.rows,
    orderItems: orderItems.rows,
    walkinBills: walkinBills.rows,
    walkinItems: walkinItems.rows,
    feedback: feedback.rows,
    menuItems: menuItems.rows,
  };
}

async function writeSummaries(client, from, to, summaries) {
  for (const table of [
    'feedback_summary',
    'item_sales_summary',
    'hourly_sales_summary',
    'daily_sales_summary',
  ]) {
    await client.query(`DELETE FROM ${table} WHERE summary_date BETWEEN $1::date AND $2::date`, [
      from,
      to,
    ]);
  }
  const { daily, hourly, items, feedback } = summaries;
  if (daily.length > 0) {
    await client.query(
      `INSERT INTO daily_sales_summary
         (summary_date, app_revenue, app_orders, app_items, walkin_revenue, walkin_bills,
          walkin_items, peak_hour, app_peak_hour, walkin_peak_hour, computed_at)
       SELECT d, ar, ao, ai, wr, wb, wi, ph, aph, wph, now()
         FROM unnest($1::date[], $2::numeric[], $3::int[], $4::int[], $5::numeric[], $6::int[],
                     $7::numeric[], $8::smallint[], $9::smallint[], $10::smallint[])
           AS t(d, ar, ao, ai, wr, wb, wi, ph, aph, wph)`,
      [
        col(daily, 'date'),
        col(daily, 'appRevenue'),
        col(daily, 'appOrders'),
        col(daily, 'appItems'),
        col(daily, 'walkinRevenue'),
        col(daily, 'walkinBills'),
        col(daily, 'walkinItems'),
        col(daily, 'peakHour'),
        col(daily, 'appPeakHour'),
        col(daily, 'walkinPeakHour'),
      ],
    );
  }
  if (hourly.length > 0) {
    await client.query(
      `INSERT INTO hourly_sales_summary
         (summary_date, hour_of_day, app_revenue, app_orders, walkin_revenue, walkin_bills, computed_at)
       SELECT d, h, ar, ao, wr, wb, now()
         FROM unnest($1::date[], $2::smallint[], $3::numeric[], $4::int[], $5::numeric[], $6::int[])
           AS t(d, h, ar, ao, wr, wb)`,
      [
        col(hourly, 'date'),
        col(hourly, 'hour'),
        col(hourly, 'appRevenue'),
        col(hourly, 'appOrders'),
        col(hourly, 'walkinRevenue'),
        col(hourly, 'walkinBills'),
      ],
    );
  }
  if (items.length > 0) {
    await client.query(
      `INSERT INTO item_sales_summary
         (summary_date, item_key, name, category, app_qty, app_revenue, walkin_qty,
          walkin_revenue, computed_at)
       SELECT d, k, n, c, aq, ar, wq, wr, now()
         FROM unnest($1::date[], $2::text[], $3::text[], $4::text[], $5::int[], $6::numeric[],
                     $7::numeric[], $8::numeric[])
           AS t(d, k, n, c, aq, ar, wq, wr)`,
      [
        col(items, 'date'),
        col(items, 'itemKey'),
        col(items, 'name'),
        col(items, 'category'),
        col(items, 'appQty'),
        col(items, 'appRevenue'),
        col(items, 'walkinQty'),
        col(items, 'walkinRevenue'),
      ],
    );
  }
  if (feedback.length > 0) {
    const star = (index) => feedback.map((row) => row.stars[index]);
    await client.query(
      `INSERT INTO feedback_summary
         (summary_date, category, ratings_count, rating_sum, star1, star2, star3, star4, star5,
          computed_at)
       SELECT d, c, n, s, s1, s2, s3, s4, s5, now()
         FROM unnest($1::date[], $2::text[], $3::int[], $4::int[], $5::int[], $6::int[],
                     $7::int[], $8::int[], $9::int[])
           AS t(d, c, n, s, s1, s2, s3, s4, s5)`,
      [
        col(feedback, 'date'),
        col(feedback, 'category'),
        col(feedback, 'count'),
        col(feedback, 'ratingSum'),
        star(0),
        star(1),
        star(2),
        star(3),
        star(4),
      ],
    );
  }
  return {
    daily: daily.length,
    hourly: hourly.length,
    items: items.length,
    feedback: feedback.length,
  };
}

export function createPgAnalyticsStore(pool) {
  const db = () => {
    if (!pool) throw new AppError('The database is not configured', 503, 'DB_UNAVAILABLE');
    return pool;
  };

  return {
    // Delete and re-insert one date range in a single transaction. `build` is the pure
    // aggregation; a held lock means another recompute is running, so nothing is touched.
    async recompute({ from, to }, build) {
      return inTransaction(db(), async (client) => {
        const { rows } = await client.query('SELECT pg_try_advisory_xact_lock($1) AS ok', [
          ANALYTICS_LOCK_KEY,
        ]);
        if (!rows[0].ok) return { ok: false };
        const source = await loadSource(client, from, to);
        const counts = await writeSummaries(client, from, to, build({ from, to, ...source }));
        return { ok: true, counts };
      });
    },

    async dailyRows(from, to) {
      const { rows } = await db().query(
        `SELECT to_char(summary_date, 'YYYY-MM-DD') AS date,
                app_revenue::float8 AS "appRevenue",
                app_orders::int AS "appOrders",
                app_items::int AS "appItems",
                walkin_revenue::float8 AS "walkinRevenue",
                walkin_bills::int AS "walkinBills",
                walkin_items::float8 AS "walkinItems",
                peak_hour::int AS "peakHour",
                app_peak_hour::int AS "appPeakHour",
                walkin_peak_hour::int AS "walkinPeakHour",
                computed_at AS "computedAt"
           FROM daily_sales_summary
          WHERE summary_date BETWEEN $1::date AND $2::date
          ORDER BY summary_date`,
        [from, to],
      );
      return rows;
    },

    async hourlyRows(from, to) {
      const { rows } = await db().query(
        `SELECT hour_of_day::int AS hour,
                sum(app_revenue)::float8 AS "appRevenue",
                sum(app_orders)::int AS "appOrders",
                sum(walkin_revenue)::float8 AS "walkinRevenue",
                sum(walkin_bills)::int AS "walkinBills"
           FROM hourly_sales_summary
          WHERE summary_date BETWEEN $1::date AND $2::date
          GROUP BY hour_of_day
          ORDER BY hour_of_day`,
        [from, to],
      );
      return rows;
    },

    async itemRows(from, to) {
      const { rows } = await db().query(
        `SELECT item_key AS key,
                (array_agg(name ORDER BY summary_date DESC))[1] AS name,
                (array_agg(category ORDER BY summary_date DESC))[1] AS category,
                sum(app_qty)::int AS "appQty",
                sum(app_revenue)::float8 AS "appRevenue",
                sum(walkin_qty)::float8 AS "walkinQty",
                sum(walkin_revenue)::float8 AS "walkinRevenue"
           FROM item_sales_summary
          WHERE summary_date BETWEEN $1::date AND $2::date
          GROUP BY item_key
          ORDER BY sum(app_revenue + walkin_revenue) DESC, item_key
          LIMIT 1000`,
        [from, to],
      );
      return rows;
    },

    async feedbackRows(from, to) {
      const { rows } = await db().query(
        `SELECT to_char(summary_date, 'YYYY-MM-DD') AS date,
                category,
                ratings_count::int AS count,
                rating_sum::int AS "ratingSum",
                ARRAY[star1, star2, star3, star4, star5]::int[] AS stars
           FROM feedback_summary
          WHERE summary_date BETWEEN $1::date AND $2::date
          ORDER BY summary_date, category`,
        [from, to],
      );
      return rows;
    },

    async status() {
      const { rows } = await db().query(
        `SELECT to_char(min(summary_date), 'YYYY-MM-DD') AS "firstDate",
                to_char(max(summary_date), 'YYYY-MM-DD') AS "lastDate",
                count(*)::int AS days,
                max(computed_at) AS "lastComputedAt"
           FROM daily_sales_summary`,
      );
      return rows[0];
    },

    // The oldest day that has anything to summarise (used for the first backfill).
    async earliestSourceDate() {
      const { rows } = await db().query(
        `SELECT to_char(
                  least(
                    (SELECT min(business_date) FROM orders WHERE status = 'completed'),
                    (SELECT min(bill_date) FROM walkin_bills)
                  ),
                  'YYYY-MM-DD'
                ) AS date`,
      );
      return rows[0].date;
    },
  };
}
