// 주식 물타기·평단가 계산 — 확인일 2026-12-07
// 평단가 = 총 매수금액 ÷ 총 수량. 목표 평단 필요 수량 n = 보유수량 × (평단 − 목표) ÷ (목표 − 추가 매수가), 정수 주는 올림
// 매도 세금(증권거래세법 시행령 5조, 2026-01-01 시행): 코스피 0.05% + 농어촌특별세 0.15% = 0.20%, 코스닥 0.20%, 코넥스 0.10%
var SELL_TAX = { kospi: 0.002, kosdaq: 0.002, konex: 0.001, none: 0 };
function average(lots) {
  var qty = 0, cost = 0;
  lots.forEach(function (l) { if (l.qty > 0 && l.price > 0) { qty += l.qty; cost += l.price * l.qty; } });
  return { qty: qty, cost: cost, avg: qty ? cost / qty : 0 };
}
// 목표 평단까지 추가로 사야 할 수량. 추가 매수가 ≥ 목표 또는 목표 ≥ 현재 평단이면 불가(null)
function needQty(qty, avg, buy, target) {
  if (!(buy < target && target < avg)) return null;
  return Math.ceil(qty * (avg - target) / (target - buy) - 1e-9);
}
// 현재가 기준 손익. fee = 매수·매도 각각 수수료율, tax = 매도 세율
function pnl(qty, cost, cur, fee, tax) {
  var buyAll = cost * (1 + fee), sellNet = qty * cur * (1 - fee - tax);
  return {
    gross: qty * cur - cost, grossRate: cost ? (qty * cur / cost - 1) : 0,
    net: sellNet - buyAll, netRate: buyAll ? sellNet / buyAll - 1 : 0,
    breakeven: qty ? buyAll / (qty * (1 - fee - tax)) : 0, // 수수료·세금 내고 본전인 매도가
    needRise: cur > 0 && qty ? buyAll / (qty * (1 - fee - tax)) / cur - 1 : 0
  };
}
// 손실률 → 본전까지 필요한 상승률: 1/(1−L) − 1
function recover(loss) { return 1 / (1 - loss) - 1; }
if (typeof module !== 'undefined') module.exports = { average: average, needQty: needQty, pnl: pnl, recover: recover, SELL_TAX: SELL_TAX };

// 검증: node avg.js
if (typeof require !== 'undefined' && require.main === module) {
  var a = require('assert'), near = function (x, y, e) { a.ok(Math.abs(x - y) <= (e || 1e-6), x + ' != ' + y); };
  // 10,000원 10주 + 8,000원 10주 → 평단 9,000원, 20주, 180,000원
  var x = average([{ price: 10000, qty: 10 }, { price: 8000, qty: 10 }, { price: 0, qty: 5 }]);
  a.deepStrictEqual(x, { qty: 20, cost: 180000, avg: 9000 });
  // 평단 50,000원 100주, 40,000원에 사서 평단 45,000 → 100×5,000/5,000 = 100주 (검산: (5,000,000+4,000,000)/200 = 45,000)
  a.strictEqual(needQty(100, 50000, 40000, 45000), 100);
  near(average([{ price: 50000, qty: 100 }, { price: 40000, qty: 100 }]).avg, 45000);
  // 나누어 떨어지지 않으면 올림 후 평단이 목표 이하: 평단 72,300·37주, 61,000원에 사서 평단 65,000 → 37×7,300/4,000 = 67.525 → 68주
  var n = needQty(37, 72300, 61000, 65000); a.strictEqual(n, 68);
  a.ok(average([{ price: 72300, qty: 37 }, { price: 61000, qty: n }]).avg <= 65000);
  a.ok(average([{ price: 72300, qty: 37 }, { price: 61000, qty: n - 1 }]).avg > 65000);
  // 불가능: 목표가 추가 매수가 이하, 목표가 현재 평단 이상
  // 이미 20주 물탄 57주·평단 68,335원 상태에서도 같은 목표면 48주 (37+20+48 = 37+68)
  a.strictEqual(needQty(57, 3895100 / 57, 61000, 65000), 48);
  a.strictEqual(needQty(100, 50000, 40000, 40000), null); a.strictEqual(needQty(100, 50000, 40000, 50000), null);
  // 손익: 20주 180,000원, 현재가 9,900원, 수수료 0, 세금 0 → +18,000원, +10%
  var p = pnl(20, 180000, 9900, 0, 0); near(p.gross, 18000); near(p.grossRate, 0.1); near(p.net, 18000); near(p.breakeven, 9000);
  // 코스피 매도세 0.20%, 수수료 0.015%: 매수 180,027 / 매도 198,000×(1−0.00215)=197,574.3 → 순손익 17,547.3
  p = pnl(20, 180000, 9900, 0.00015, SELL_TAX.kospi); near(p.net, 17547.3, 0.01); near(p.breakeven, 180027 / (20 * 0.99785), 1e-6);
  a.ok(p.breakeven > 9000 && p.breakeven < 9030); // 본전 매도가 약 9,021원
  // 세율: 코스피 0.05%+농특 0.15%, 코스닥 0.20%, 코넥스 0.10%
  a.strictEqual(SELL_TAX.kospi, 0.0005 + 0.0015); a.strictEqual(SELL_TAX.kosdaq, 0.002); a.strictEqual(SELL_TAX.konex, 0.001);
  // 본전 상승률: −10% → 11.11%, −20% → 25%, −50% → 100%
  near(recover(0.1), 1 / 9); near(recover(0.2), 0.25); near(recover(0.5), 1);
  console.log('ok 평단가·물타기 검증 통과');
}
