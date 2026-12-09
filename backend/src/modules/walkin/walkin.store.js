import { AppError } from '../../utils/errors.js';

const num = (value) => (value === null || value === undefined ? null : Number(value));

// Dates and times are formatted in SQL so the pg driver never turns them into JS Dates.
const BILL_SELECT = `
  b.bill_id, b.bill_no,
  to_char(b.bill_date, 'YYYY-MM-DD') as bill_date,
  to_char(b.bill_time, 'HH24:MI') as bill_time,
  b.table_no, b.server_name, b.customer_name, b.customer_phone, b.payment_method,
  b.subtotal, b.discount, b.tax_rate, b.tax, b.cgst, b.sgst, b.service_charge, b.round_off,
  b.grand_total, b.image_url, b.image_public_id, b.warnings, b.created_by, b.created_at
`;

function mapBill(r) {
  return {
    id: r.bill_id,
    billNo: r.bill_no,
    billDate: r.bill_date,
    billTime: r.bill_time,
    tableNo: r.table_no,
    serverName: r.server_name,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    paymentMethod: r.payment_method,
    subtotal: num(r.subtotal),
    discount: num(r.discount),
    taxRate: num(r.tax_rate),
    tax: num(r.tax),
    cgst: num(r.cgst),
    sgst: num(r.sgst),
    serviceCharge: num(r.service_charge),
    roundOff: num(r.round_off),
    grandTotal: num(r.grand_total),
    imageUrl: r.image_url,
    imagePublicId: r.image_public_id,
    warnings: r.warnings ?? [],
    createdBy: r.created_by,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

function mapItem(r) {
  return {
    lineNo: r.line_no,
    name: r.name,
    quantity: Number(r.quantity),
    unitPrice: Number(r.unit_price),
    amount: Number(r.amount),
  };
}

const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

// One statement inserts the bill and all its lines, so a failure never leaves a half-saved bill.
const INSERT_BILL = `
  with b as (
    insert into walkin_bills (
      bill_no, bill_date, bill_time, table_no, server_name, customer_name, customer_phone,
      payment_method, subtotal, discount, tax_rate, tax, cgst, sgst, service_charge, round_off,
      grand_total, image_url, image_public_id, warnings, created_by
    ) values (
      $1, $2, $3, $4, $5, $6, $7,
      $8, $9, $10, $11, $12, $13, $14, $15, $16,
      $17, $18, $19, $20::jsonb, $21
    )
    returning bill_id
  ), i as (
    insert into walkin_bill_items (bill_id, line_no, name, quantity, unit_price, amount)
    select b.bill_id, t.line_no, t.name, t.quantity, t.unit_price, t.amount
    from b
    cross join unnest($22::int[], $23::text[], $24::numeric[], $25::numeric[], $26::numeric[])
      as t(line_no, name, quantity, unit_price, amount)
  )
  select bill_id from b
`;

export function createPgWalkinStore(pool) {
  async function getBill(id) {
    const bill = await pool.query(
      `select ${BILL_SELECT} from walkin_bills b where b.bill_id = $1`,
      [id],
    );
    if (bill.rows.length === 0) return null;
    const items = await pool.query(
      `select line_no, name, quantity, unit_price, amount
         from walkin_bill_items where bill_id = $1 order by line_no`,
      [id],
    );
    return { ...mapBill(bill.rows[0]), items: items.rows.map(mapItem) };
  }

  async function createBill({ bill, items, image, warnings, createdBy }) {
    const params = [
      bill.billNo,
      bill.billDate,
      bill.billTime,
      bill.tableNo,
      bill.serverName,
      bill.customerName,
      bill.customerPhone,
      bill.paymentMethod,
      bill.subtotal,
      bill.discount,
      bill.taxRate,
      bill.tax,
      bill.cgst,
      bill.sgst,
      bill.serviceCharge,
      bill.roundOff,
      bill.grandTotal,
      image?.url ?? null,
      image?.publicId ?? null,
      JSON.stringify(warnings ?? []),
      createdBy ?? null,
      items.map((_, index) => index + 1),
      items.map((item) => item.name),
      items.map((item) => item.quantity),
      items.map((item) => item.unitPrice),
      items.map((item) => item.amount),
    ];

    let billId;
    try {
      const { rows } = await pool.query(INSERT_BILL, params);
      billId = rows[0].bill_id;
    } catch (err) {
      if (err && err.code === '23505') {
        throw new AppError(
          'A bill with this number and date is already saved',
          409,
          'DUPLICATE_BILL',
        );
      }
      throw err;
    }
    return getBill(billId);
  }

  async function listBills({ from, to, q, limit, offset }) {
    const pattern = q ? `%${escapeLike(q)}%` : null;
    const { rows } = await pool.query(
      `select ${BILL_SELECT},
              (select count(*) from walkin_bill_items i where i.bill_id = b.bill_id)::int as item_count
         from walkin_bills b
        where ($1::date is null or b.bill_date >= $1::date)
          and ($2::date is null or b.bill_date <= $2::date)
          and ($3::text is null
               or b.bill_no ilike $3::text
               or b.table_no ilike $3::text
               or b.server_name ilike $3::text
               or b.customer_name ilike $3::text)
        order by b.bill_date desc, b.bill_time desc nulls last, b.created_at desc, b.bill_id desc
        limit $4 offset $5`,
      [from ?? null, to ?? null, pattern, limit, offset],
    );
    return rows.map((r) => ({ ...mapBill(r), itemCount: r.item_count }));
  }

  async function summary({ from, to }) {
    const { rows } = await pool.query(
      `select count(*)::int as bills, coalesce(sum(grand_total), 0) as total
         from walkin_bills
        where bill_date >= $1::date and bill_date <= $2::date`,
      [from, to],
    );
    return { bills: rows[0].bills, total: Number(rows[0].total) };
  }

  async function deleteBill(id) {
    const { rows } = await pool.query(
      'delete from walkin_bills where bill_id = $1 returning image_public_id',
      [id],
    );
    if (rows.length === 0) return null;
    return { imagePublicId: rows[0].image_public_id };
  }

  return { createBill, getBill, listBills, summary, deleteBill };
}
