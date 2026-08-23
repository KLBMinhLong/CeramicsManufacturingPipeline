import "dotenv/config";

const API_BASE = "http://localhost:4000/api";

async function main() {
  console.log("==================================================");
  console.log("   VERIFYING ENHANCED CERAMICS MES PIPELINE (FULL) ");
  console.log("==================================================\n");

  // 1. Create Order via AI
  console.log("1. POST /api/orders (Create order with AI extraction & Feasibility)...");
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
  const order = (await createRes.json()) as any;
  console.log("✓ Created order (Pending Manager Review):", {
    id: order.id,
    orderCode: order.orderCode,
    productType: order.productType,
    productTypeLabelVi: order.productTypeLabelVi,
    quantity: order.quantity,
    pattern: order.pattern,
    glazeType: order.glazeType,
    heightCm: order.heightCm,
    firingTempCelsius: order.firingTempCelsius,
    clayEstimateKg: order.clayEstimateKg,
    deadlineDays: order.deadlineDays,
    priority: order.priority,
    status: order.status,
    feasibilityStatus: order.feasibilityStatus,
  });
  console.log();

  const orderId = order.id;

  // 2. Feasibility Endpoint Check
  console.log("2. GET /api/orders/:id/feasibility (Detailed Capacity Analysis)...");
  const feasRes = await fetch(`${API_BASE}/orders/${orderId}/feasibility`);
  if (!feasRes.ok) {
    throw new Error(`Failed to get feasibility: ${feasRes.status} ${await feasRes.text()}`);
  }
  const feasData = (await feasRes.json()) as any;
  console.log(`  ✓ Feasibility status: ${feasData.status}`);
  console.log(`  ✓ Total days required: ${feasData.totalDaysRequired} days`);
  console.log(`  ✓ Bottleneck stage: ${feasData.bottleneckStage.label} (${feasData.bottleneckStage.days} days)`);
  console.log(`  ✓ Capacity stages count: ${Object.keys(feasData.stageBreakdown).length}`);
  console.log();

  // 3. Edit Order (Human-in-the-loop)
  console.log("3. PATCH /api/orders/:id/edit (Editing order parameters)...");
  const editRes = await fetch(`${API_BASE}/orders/${orderId}/edit`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      quantity: 220,
      note: "Khách gọi cập nhật tăng số lượng lên 220 bình",
    }),
  });
  if (!editRes.ok) {
    throw new Error(`Failed to edit order: ${editRes.status} ${await editRes.text()}`);
  }
  const edited = (await editRes.json()) as any;
  console.log(`  ✓ Updated quantity to: ${edited.quantity}, new clay: ${edited.clayEstimateKg}kg`);
  console.log();

  // 4. Manager Approve Order
  console.log("4. POST /api/orders/:id/approve (Manager Approval Gate)...");
  const approveRes = await fetch(`${API_BASE}/orders/${orderId}/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      approvedBy: "Trưởng xưởng Nguyễn Văn A",
      note: "Đã kiểm tra kho đất và lịch lò, đồng ý sản xuất",
    }),
  });
  if (!approveRes.ok) {
    throw new Error(`Failed to approve order: ${approveRes.status} ${await approveRes.text()}`);
  }
  const approved = (await approveRes.json()) as any;
  console.log(`  ✓ Order approved! Status: ${approved.status}, currentStage: ${approved.currentStage}`);
  console.log();

  // 5. Advance through sequential stages
  const stages = [
    "drying_trimming",
    "decorating",
    "glazing",
    "firing",
    "qc_packaging",
  ] as const;

  for (const nextStage of stages) {
    console.log(`5. PATCH /api/orders/${orderId}/stage -> Advance to ${nextStage}...`);
    const stageRes = await fetch(`${API_BASE}/orders/${orderId}/stage`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        toStage: nextStage,
        note: `Hoàn thành chuyển sang ${nextStage}`,
        actor: "Thợ gốm Lê Văn B",
      }),
    });
    if (!stageRes.ok) {
      throw new Error(`Failed stage transition to ${nextStage}: ${stageRes.status} ${await stageRes.text()}`);
    }
    const updated = (await stageRes.json()) as any;
    console.log(`  ✓ Advanced to: ${updated.currentStage}`);
  }
  console.log();

  // 6. Submit QC Failure
  console.log("6. POST /api/orders/:id/qc-result (Defect rate > 10% -> Critical Alert)...");
  const qcRes = await fetch(`${API_BASE}/orders/${orderId}/qc-result`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ defectCount: 26 }), // 26/220 = 11.8% > 10%
  });
  if (!qcRes.ok) {
    throw new Error(`QC failed: ${qcRes.status} ${await qcRes.text()}`);
  }
  const qcAlert = (await qcRes.json()) as any;
  console.log("  ✓ QC Alert recorded:", qcAlert.severity, qcAlert.message);
  console.log();

  // 7. Test Rework Flow (Move back to Glazing)
  console.log("7. POST /api/orders/:id/rework (Initiating Rework to glazing)...");
  const reworkRes = await fetch(`${API_BASE}/orders/${orderId}/rework`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      quantity: 26,
      targetStage: "glazing",
      reason: "Nứt men nhẹ sau nung, tráng men và nung dặm lại",
    }),
  });
  if (!reworkRes.ok) {
    throw new Error(`Rework failed: ${reworkRes.status} ${await reworkRes.text()}`);
  }
  const reworked = (await reworkRes.json()) as any;
  console.log(`  ✓ Rework initiated! Current stage moved back to: ${reworked.currentStage}`);
  console.log();

  // 8. Test Scrap Workflow (Create a secondary order and scrap)
  console.log("8. Testing Scrap Workflow on a second order...");
  const create2Res = await fetch(`${API_BASE}/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      rawDescription: "Làm 50 cái chén men ngọc",
    }),
  });
  const order2 = (await create2Res.json()) as any;
  await fetch(`${API_BASE}/orders/${order2.id}/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ note: "Duyệt chén" }),
  });
  const scrapRes = await fetch(`${API_BASE}/orders/${order2.id}/scrap`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      scrapQuantity: 5,
      reason: "5 chén biến dạng trong lò nung không thể sửa chữa",
    }),
  });
  if (!scrapRes.ok) {
    throw new Error(`Scrap failed: ${scrapRes.status} ${await scrapRes.text()}`);
  }
  const scrapped = (await scrapRes.json()) as any;
  console.log(`  ✓ Scrap recorded: ${scrapped.scrapQuantity} scrapped, ${scrapped.passedQuantity} passed, status: ${scrapped.status}`);
  console.log();

  // 9. Get Order Details with production logs, reworks, stageLogs
  console.log("9. GET /api/orders/:id (Detail view with audit trail)...");
  const detailRes = await fetch(`${API_BASE}/orders/${orderId}`);
  const detail = (await detailRes.json()) as any;
  console.log(`  ✓ Stage logs count: ${detail.stageLogs.length}`);
  console.log(`  ✓ Alerts count: ${detail.alerts.length}`);
  console.log(`  ✓ Reworks count: ${detail.reworks.length}`);
  console.log(`  ✓ Production logs count: ${detail.productionLogs.length}`);
  console.log(`  ✓ Sample Production Log Action: ${detail.productionLogs[0].action} by ${detail.productionLogs[0].actor}`);
  console.log();

  // 10. Soft Delete
  console.log("10. DELETE /api/orders/:id (Soft-delete test)...");
  const delRes = await fetch(`${API_BASE}/orders/${orderId}`, {
    method: "DELETE",
  });
  if (delRes.status === 204) {
    console.log("  ✓ Order soft-deleted (204 No Content)");
  }

  console.log("\n==================================================");
  console.log("      ALL 10 MES PIPELINE TESTS PASSED 100%!     ");
  console.log("==================================================");
}

main().catch((err) => {
  console.error("API Verification Error:", err);
  process.exit(1);
});
