-- Up Migration

-- Phase 5A: pre-aggregated analytics. Every row is derived data (IST calendar days)
-- and can be rebuilt from orders, order_items, walkin_bills and feedback.

CREATE TABLE daily_sales_summary (
  summary_date date PRIMARY KEY,
  app_revenue numeric(12,2) NOT NULL DEFAULT 0,
  app_orders integer NOT NULL DEFAULT 0,
  app_items integer NOT NULL DEFAULT 0,
  walkin_revenue numeric(12,2) NOT NULL DEFAULT 0,
  walkin_bills integer NOT NULL DEFAULT 0,
  walkin_items numeric(12,3) NOT NULL DEFAULT 0,
  peak_hour smallint CHECK (peak_hour BETWEEN 0 AND 23),
  app_peak_hour smallint CHECK (app_peak_hour BETWEEN 0 AND 23),
  walkin_peak_hour smallint CHECK (walkin_peak_hour BETWEEN 0 AND 23),
  computed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE hourly_sales_summary (
  summary_date date NOT NULL,
  hour_of_day smallint NOT NULL CHECK (hour_of_day BETWEEN 0 AND 23),
  app_revenue numeric(12,2) NOT NULL DEFAULT 0,
  app_orders integer NOT NULL DEFAULT 0,
  walkin_revenue numeric(12,2) NOT NULL DEFAULT 0,
  walkin_bills integer NOT NULL DEFAULT 0,
  computed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (summary_date, hour_of_day)
);

-- item_key is 'm:<menu item id>' for menu items, else 'n:<normalised name>' (walk-in only items).
CREATE TABLE item_sales_summary (
  summary_date date NOT NULL,
  item_key text NOT NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'Uncategorised',
  app_qty integer NOT NULL DEFAULT 0,
  app_revenue numeric(12,2) NOT NULL DEFAULT 0,
  walkin_qty numeric(12,3) NOT NULL DEFAULT 0,
  walkin_revenue numeric(12,2) NOT NULL DEFAULT 0,
  computed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (summary_date, item_key)
);

-- Online orders only: walk-in bills carry no rating.
CREATE TABLE feedback_summary (
  summary_date date NOT NULL,
  category text NOT NULL CHECK (category IN ('food', 'service', 'wait_time', 'billing', 'other')),
  ratings_count integer NOT NULL DEFAULT 0,
  rating_sum integer NOT NULL DEFAULT 0,
  star1 integer NOT NULL DEFAULT 0,
  star2 integer NOT NULL DEFAULT 0,
  star3 integer NOT NULL DEFAULT 0,
  star4 integer NOT NULL DEFAULT 0,
  star5 integer NOT NULL DEFAULT 0,
  computed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (summary_date, category)
);

COMMENT ON TABLE daily_sales_summary IS 'Derived. One row per IST day, zero-filled. Completed app orders + saved walk-in bills.';
COMMENT ON TABLE hourly_sales_summary IS 'Derived. Only hours with sales. Walk-in bills without a time are not here.';
COMMENT ON TABLE item_sales_summary IS 'Derived. App and walk-in items merged by menu item or normalised name.';
COMMENT ON TABLE feedback_summary IS 'Derived. Ratings per IST business day and topic (online orders only).';

-- Down Migration

DROP TABLE IF EXISTS feedback_summary;
DROP TABLE IF EXISTS item_sales_summary;
DROP TABLE IF EXISTS hourly_sales_summary;
DROP TABLE IF EXISTS daily_sales_summary;
