// Платёжные адаптеры. Ключей мерчанта пока нет — реестр пуст, UI показывает «оплата скоро будет доступна».
// Реализации (Payme Merchant API — JSON-RPC, Click SHOP API — prepare/complete, Uzum Merchant API)
// подключаются здесь и регистрируются в worker.ts при наличии ключей в env.
export interface Invoice {
  id: string;
  number: string;
  amount: number; // тийины
  plan: string;
  period: string;
}

export interface PaymentProvider {
  id: 'click' | 'payme' | 'uzum';
  /** Ссылка на страницу оплаты провайдера. Данные карт к нам не попадают. */
  createPaymentUrl(invoice: Invoice, returnUrl: string): Promise<string>;
  /** Обработка уведомления провайдера; возвращает ответ провайдеру и, если оплата прошла, id счёта. */
  handleCallback(req: Request): Promise<{ response: Response; paidInvoiceId: string | null; providerTx: string | null }>;
}
