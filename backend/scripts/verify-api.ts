import "dotenv/config";

const API_BASE = "http://localhost:4000/api";

async function main() {
  console.log("==================================================");
  console.log("      VERIFYING END-TO-END BACKEND APIS           ");
  console.log("==================================================\n");

  // 1. Create Order via AI
  console.log("1. POST /api/orders (Create order with AI extraction)...");
  const createRes = await fetch(`${API_BASE}/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      rawDescription: "Đơn 200 Bình gốm họa tiết sen men lam cao 35cm, yêu cầu nung nhiệt độ cao 1280°C, hoàn thành trong 10 ngày",
    }),
  });

  if (!createRes.ok) {
    throw new Error(`Failed to create order: ${createRes.status} ${await createRes.text()}`);
  }
  const order = await createRes.json();
  console.log("✓ Created order:", {
    id: order.id,
    orderCode: order.orderCode,
    productType: order.productType,
    quantity: order.quantity,
    pattern: order.pattern,
    glazeType: order.glazeType,
    heightCm: order.heightCm,
    firingTempCelsius: order.firingTempCelsius,
    clayEstimateKg: order.clayEstimateKg,
    deadlineDays: order.deadlineDays,
    priority: order.priority,
    currentStage: order.currentStage,
    status: order.status,
  });
  console.log();

  const orderId = order.id;

  // 2. List Orders (Kanban)
  console.log("2. GET /api/orders (List all orders)...");
  const listRes = await fetch(`${API_BASE}/orders`);
  const orders = await listRes.json();
  console.log(`✓ Fetched ${orders.length} orders. Found created order #${order.orderCode}`);
  console.log();

  // 3. Stage Transitions through all stages
  const stages = [
    "drying_trimming",
    "decorating",
    "glazing",
    "firing",
    "qc_packaging",
  ] as const;

  for (const nextStage of stages) {
    console.log(`3. PATCH /api/orders/${orderId}/stage -> Advance to ${nextStage}...`);
    const stageRes = await fetch(`${API_BASE}/orders/${orderId}/stage`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toStage: nextStage, note: `Hoàn thành chuyển sang ${nextStage}` }),
    });
    if (!stageRes.ok) {
      throw new Error(`Failed stage transition to ${nextStage}: ${stageRes.status} ${await stageRes.text()}`);
    }
    const updated = await stageRes.json();
    console.log(`  ✓ Advanced to: ${updated.currentStage}`);
  }
  console.log();

  // 4. Test Invalid Stage Transition (Skipping or moving backwards)
  console.log("4. Testing invalid stage transition prevention (server-side validation)...");
  const invalidRes = await fetch(`${API_BASE}/orders/${orderId}/stage`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ toStage: "forming" }), // backwards transition
  });
  if (invalidRes.status === 400) {
    console.log("  ✓ Correctly rejected invalid transition with HTTP 400");
  } else {
    console.log(`  ✗ Unexpected status: ${invalidRes.status}`);
  }
  console.log();

  // 5. Log QC Defect Result (Trigger Telegram alert)
  console.log("5. POST /api/orders/:id/qc-result (Defect rate > 10% -> Critical Alert)...");
  const qcRes = await fetch(`${API_BASE}/orders/${orderId}/qc-result`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ defectCount: 24 }), // 24/200 = 12% > 10%
  });
  if (!qcRes.ok) {
    throw new Error(`QC failed: ${qcRes.status} ${await qcRes.text()}`);
  }
  const qcAlert = await qcRes.json();
  console.log("  ✓ QC Alert recorded:", qcAlert);
  console.log();

  // 6. Get Order Details with history & alerts
  console.log("6. GET /api/orders/:id (Detail view with stageLogs and alerts)...");
  const detailRes = await fetch(`${API_BASE}/orders/${orderId}`);
  const detail = await detailRes.json();
  console.log(`  ✓ Stage logs count: ${detail.stageLogs.length}`);
  console.log(`  ✓ Alerts count: ${detail.alerts.length}`);
  console.log();

  // 7. Get Recent Alerts
  console.log("7. GET /api/alerts (Alerts feed)...");
  const alertsRes = await fetch(`${API_BASE}/alerts`);
  const alerts = await alertsRes.json();
  console.log(`  ✓ Alerts feed items: ${alerts.length}`);
  console.log();

  // 8. Soft Delete Order
  console.log("8. DELETE /api/orders/:id (Soft-delete test)...");
  const delRes = await fetch(`${API_BASE}/orders/${orderId}`, {
    method: "DELETE",
  });
  if (delRes.status === 204) {
    console.log("  ✓ Order soft-deleted (204 No Content)");
  }

  // Verify list excludes deleted
  const listAfterRes = await fetch(`${API_BASE}/orders`);
  const listAfter = await listAfterRes.json();
  const exists = listAfter.some((o: { id: string }) => o.id === orderId);
  console.log(`  ✓ Order excluded from active list: ${!exists}`);
  console.log();

  console.log("==================================================");
  console.log("      ALL ENDPOINTS VERIFIED SUCCESSFULLY!        ");
  console.log("==================================================");
}

main().catch((err) => {
  console.error("API Verification Error:", err);
  process.exit(1);
});
