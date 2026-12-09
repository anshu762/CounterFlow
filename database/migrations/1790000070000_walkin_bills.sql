-- Up Migration

create table walkin_bills (
  bill_id uuid primary key default gen_random_uuid(),
  bill_no text,
  bill_date date not null,
  bill_time time,
  table_no text,
  server_name text,
  customer_name text,
  customer_phone text,
  payment_method text check (payment_method in ('cash', 'upi', 'card', 'other')),
  subtotal numeric(10,2),
  discount numeric(10,2),
  tax_rate numeric(5,2) check (tax_rate between 0 and 100),
  tax numeric(10,2),
  cgst numeric(10,2),
  sgst numeric(10,2),
  service_charge numeric(10,2),
  round_off numeric(10,2) check (round_off between -1000 and 1000),
  grand_total numeric(10,2) not null check (grand_total >= 0),
  image_url text,
  image_public_id text,
  warnings jsonb not null default '[]'::jsonb,
  created_by uuid references admin_users (user_id) on delete restrict,
  created_at timestamptz not null default now()
);

-- The same printed bill number on the same bill date can only be saved once.
create unique index walkin_bills_bill_no_date_uidx
  on walkin_bills (bill_no, bill_date)
  where bill_no is not null;

create index walkin_bills_bill_date_idx on walkin_bills (bill_date desc);

create table walkin_bill_items (
  item_id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references walkin_bills (bill_id) on delete cascade,
  line_no integer not null check (line_no >= 1),
  name text not null,
  quantity numeric(8,3) not null check (quantity > 0),
  unit_price numeric(10,2) not null check (unit_price >= 0),
  amount numeric(10,2) not null check (amount >= 0),
  unique (bill_id, line_no)
);

-- Down Migration

drop table if exists walkin_bill_items;
drop table if exists walkin_bills;