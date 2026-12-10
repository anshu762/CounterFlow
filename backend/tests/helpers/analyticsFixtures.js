// Fixed data for the analytics tests. Monday 2 March 2026 to Wednesday 4 March 2026.
// Instants are written in UTC; India is UTC+05:30, so 04:30Z is 10:00 IST.
export const MENU = [
  { itemId: 'm1', name: 'Americano', category: 'Hot Coffee' },
  { itemId: 'm2', name: 'Samosa', category: 'Snacks' },
];

export const makeSource = () => ({
  menuItems: MENU.map((item) => ({ ...item })),
  orders: [
    { businessDate: '2026-03-02', placedAt: new Date('2026-03-02T04:30:00Z'), grandTotal: 100.5 },
    { businessDate: '2026-03-02', placedAt: new Date('2026-03-02T04:45:00Z'), grandTotal: 200 },
    { businessDate: '2026-03-02', placedAt: new Date('2026-03-02T09:00:00Z'), grandTotal: 150.25 },
    // 00:10 IST on the 4th is still the 3rd in UTC, but belongs to the 4th for the cafe.
    { businessDate: '2026-03-04', placedAt: new Date('2026-03-03T18:40:00Z'), grandTotal: 80 },
  ],
  orderItems: [
    {
      businessDate: '2026-03-02',
      itemId: 'm1',
      name: 'Americano',
      category: 'Hot Coffee',
      quantity: 3,
      lineTotal: 300,
    },
    {
      businessDate: '2026-03-02',
      itemId: 'm2',
      name: 'Samosa',
      category: 'Snacks',
      quantity: 1,
      lineTotal: 50.75,
    },
    {
      businessDate: '2026-03-04',
      itemId: 'm1',
      name: 'Americano',
      category: 'Hot Coffee',
      quantity: 1,
      lineTotal: 80,
    },
  ],
  walkinBills: [
    { billDate: '2026-03-02', billTime: '10:20:00', grandTotal: 120 },
    { billDate: '2026-03-02', billTime: null, grandTotal: 60 },
  ],
  walkinItems: [
    { billDate: '2026-03-02', name: '  americano ', quantity: 2, amount: 120 },
    { billDate: '2026-03-02', name: 'Brownie Special', quantity: 1, amount: 60 },
  ],
  feedback: [
    { businessDate: '2026-03-02', rating: 5, category: 'food' },
    { businessDate: '2026-03-02', rating: 4, category: 'food' },
    { businessDate: '2026-03-02', rating: 2, category: 'wait_time' },
  ],
});

export const RANGE = { from: '2026-03-02', to: '2026-03-04' };
// 10:30 IST on 10 March 2026.
export const NOW = new Date('2026-03-10T05:00:00Z');
