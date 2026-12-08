const TAX_RATE = 0.08;
const STORAGE_KEY = "dailyMartPOS";

/* ---------------- Data ---------------- */
let db = loadData();

function loadData() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (saved) return saved;
    } catch (e) { /* ignore */ }

    return {
        nextId: 100,
        products: [
            { id: 1, name: "Rice 1kg", category: "Grocery", price: 250, stock: 50 },
            { id: 2, name: "Milk Packet", category: "Dairy", price: 120, stock: 30 },
            { id: 3, name: "Bread", category: "Bakery", price: 150, stock: 20 },
            { id: 4, name: "Eggs (10)", category: "Dairy", price: 380, stock: 25 },
            { id: 5, name: "Tea 200g", category: "Beverages", price: 450, stock: 40 }
        ],
        customers: [
            { id: 1, name: "Customer 1", phone: "0771234567", email: "customer1@mail.com" },
            { id: 2, name: "Customer 2", phone: "0712345678", email: "customer2@mail.com" },
            { id: 3, name: "Customer 3", phone: "0753456789", email: "customer3@mail.com" }
        ],
        orders: []
    };
}

let bill = []; // [{ productId, qty }]

function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function newId() {
    return db.nextId++;
}

/* ---------------- Helpers ---------------- */
const money = n => "Rs." + Number(n).toFixed(2);

function esc(text) {
    const d = document.createElement("div");
    d.textContent = text;
    return d.innerHTML;
}

function findSection(headingText) {
    return [...document.querySelectorAll("body > div")].find(d => {
        const h = d.querySelector("h2");
        return h && h.textContent.trim().toLowerCase() === headingText;
    });
}

/* ---------------- Grab existing elements ---------------- */
const navButtons = [...document.querySelectorAll(".button-container button")];
const searchInput = document.querySelector('input[type="text"]');

const billSection = findSection("current bill");
const customerSelect = document.querySelector("select");
const customerSelectBox = customerSelect.parentElement;
const totalsBox = [...document.querySelectorAll("body > div")].find(d => d.textContent.includes("Subtotal"));
const [subtotalLabel, taxLabel, totalLabel] = totalsBox.querySelectorAll("label");
const billActionsBox = [...document.querySelectorAll("body > div")].find(d => d.textContent.includes("Clear bill"));
const clearBtn = [...billActionsBox.querySelectorAll("button")].find(b => b.textContent.trim() === "Clear bill");
const chargeBtn = [...billActionsBox.querySelectorAll("button")].find(b => b.textContent.trim() === "Charge");

const productsSection = findSection("products");
const customersSection = findSection("customers");
const ordersSection = findSection("orders");
const addProductBtn = productsSection.querySelector("button");
const addCustomerBtn = customersSection.querySelector("button");

/* ---------------- Create the extra elements ---------------- */
// extra styles (so you don't need to edit style.css)
const extraStyle = document.createElement("style");
extraStyle.textContent = `
    .product-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
    .product-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; cursor: pointer; transition: .2s; }
    .product-card:hover { border-color: #2563eb; box-shadow: 0 2px 8px rgba(37,99,235,.2); }
    .product-card.out { opacity: .5; cursor: not-allowed; }
    .product-card strong { display: block; margin-bottom: 4px; }
    .product-card small { color: #64748b; display: block; }
    .product-card .price { color: #1e40af; font-weight: bold; margin-top: 6px; }
    .data-table { width: 100%; border-collapse: collapse; font-size: 14px; }
    .data-table th, .data-table td { text-align: left; padding: 10px; border-bottom: 1px solid #e2e8f0; }
    .data-table th { background: #f1f5f9; color: #1e40af; }
    .bill-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
    .bill-row .qty { display: flex; align-items: center; gap: 6px; }
    .btn-small { padding: 4px 10px !important; font-size: 13px !important; }
    .btn-danger { background-color: #dc2626 !important; }
    .btn-danger:hover { background-color: #991b1b !important; }
    .btn-active { background-color: #1e3a8a !important; outline: 2px solid #93c5fd; }
    .empty { color: #64748b; font-size: 14px; padding: 8px 0; }
    .badge { padding: 3px 10px; border-radius: 12px; font-size: 12px; font-weight: bold; }
    .badge.completed { background: #dcfce7; color: #166534; }
    .badge.cancelled { background: #fee2e2; color: #991b1b; }
    .hidden { display: none !important; }
`;
document.head.appendChild(extraStyle);

// product grid (checkout) - placed under the search box
const productGridBox = document.createElement("div");
productGridBox.innerHTML = `<h2>Select products</h2><div class="product-grid"></div>`;
searchInput.insertAdjacentElement("afterend", productGridBox);
const productGrid = productGridBox.querySelector(".product-grid");

// bill items list - inside "Current bill" box
const billItemsBox = document.createElement("div");
billSection.appendChild(billItemsBox);

// tables for the three management sections
productsSection.querySelector("label").remove();
customersSection.querySelector("label").remove();
ordersSection.querySelector("label").remove();

const productsTableBox = document.createElement("div");
const customersTableBox = document.createElement("div");
const ordersTableBox = document.createElement("div");
productsSection.appendChild(productsTableBox);
customersSection.appendChild(customersTableBox);
ordersSection.appendChild(ordersTableBox);

/* ---------------- Navigation ---------------- */
const views = {
    checkout: [searchInput, productGridBox, billSection, customerSelectBox, totalsBox, billActionsBox],
    products: [productsSection],
    customers: [customersSection],
    order: [ordersSection]
};

function showView(name) {
    Object.values(views).flat().forEach(el => el.classList.add("hidden"));
    views[name].forEach(el => el.classList.remove("hidden"));

    navButtons.forEach(b => {
        const key = b.textContent.trim().toLowerCase();
        b.classList.toggle("btn-active", key === name);
    });
}

navButtons.forEach(b => {
    b.addEventListener("click", () => showView(b.textContent.trim().toLowerCase()));
});

/* ---------------- Checkout ---------------- */
function renderProductGrid() {
    const term = searchInput.value.trim().toLowerCase();
    const list = db.products.filter(p =>
        p.name.toLowerCase().includes(term) || p.category.toLowerCase().includes(term)
    );

    if (list.length === 0) {
        productGrid.innerHTML = `<div class="empty">No products found.</div>`;
        return;
    }

    productGrid.innerHTML = list.map(p => `
        <div class="product-card ${p.stock <= 0 ? "out" : ""}" data-id="${p.id}">
            <strong>${esc(p.name)}</strong>
            <small>${esc(p.category)}</small>
            <small>${p.stock > 0 ? "Stock: " + p.stock : "Out of stock"}</small>
            <div class="price">${money(p.price)}</div>
        </div>
    `).join("");
}

productGrid.addEventListener("click", e => {
    const card = e.target.closest(".product-card");
    if (!card) return;
    addToBill(Number(card.dataset.id));
});

searchInput.addEventListener("input", renderProductGrid);

function addToBill(productId) {
    const product = db.products.find(p => p.id === productId);
    if (!product || product.stock <= 0) return;

    const line = bill.find(l => l.productId === productId);
    if (line) {
        if (line.qty >= product.stock) {
            alert("Only " + product.stock + " in stock.");
            return;
        }
        line.qty++;
    } else {
        bill.push({ productId, qty: 1 });
    }
    renderBill();
}

function renderBill() {
    if (bill.length === 0) {
        billItemsBox.innerHTML = `<div class="empty">No items added yet.</div>`;
    } else {
        billItemsBox.innerHTML = bill.map(line => {
            const p = db.products.find(x => x.id === line.productId);
            return `
                <div class="bill-row" data-id="${p.id}">
                    <span>${esc(p.name)}<br><small>${money(p.price)}</small></span>
                    <span class="qty">
                        <button class="btn-small" data-act="minus">-</button>
                        ${line.qty}
                        <button class="btn-small" data-act="plus">+</button>
                    </span>
                    <strong>${money(p.price * line.qty)}</strong>
                    <button class="btn-small btn-danger" data-act="remove">x</button>
                </div>`;
        }).join("");
    }

    const { subtotal, tax, total } = calcTotals();
    subtotalLabel.textContent = "Subtotal: " + money(subtotal);
    taxLabel.textContent = "Tax(8%): " + money(tax);
    totalLabel.textContent = "Total: " + money(total);
}

function calcTotals() {
    const subtotal = bill.reduce((sum, line) => {
        const p = db.products.find(x => x.id === line.productId);
        return sum + p.price * line.qty;
    }, 0);
    const tax = subtotal * TAX_RATE;
    return { subtotal, tax, total: subtotal + tax };
}

billItemsBox.addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const id = Number(btn.closest(".bill-row").dataset.id);
    const line = bill.find(l => l.productId === id);
    const product = db.products.find(p => p.id === id);

    if (btn.dataset.act === "plus") {
        if (line.qty < product.stock) line.qty++;
        else alert("Only " + product.stock + " in stock.");
    } else if (btn.dataset.act === "minus") {
        line.qty--;
        if (line.qty <= 0) bill = bill.filter(l => l.productId !== id);
    } else if (btn.dataset.act === "remove") {
        bill = bill.filter(l => l.productId !== id);
    }
    renderBill();
});

function renderCustomerSelect() {
    const current = customerSelect.value;
    customerSelect.innerHTML =
        `<option value="">Customer (Walk-in)</option>` +
        db.customers.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
    customerSelect.value = db.customers.some(c => String(c.id) === current) ? current : "";
}

clearBtn.addEventListener("click", () => {
    if (bill.length && !confirm("Clear the current bill?")) return;
    bill = [];
    renderBill();
});

chargeBtn.addEventListener("click", () => {
    if (bill.length === 0) {
        alert("The bill is empty.");
        return;
    }

    const { subtotal, tax, total } = calcTotals();
    const customer = db.customers.find(c => String(c.id) === customerSelect.value);

    const order = {
        id: newId(),
        date: new Date().toLocaleString(),
        customer: customer ? customer.name : "Walk-in",
        items: bill.map(l => ({ productId: l.productId, qty: l.qty })),
        subtotal, tax, total,
        status: "Completed"
    };

    // reduce stock
    bill.forEach(l => {
        const p = db.products.find(x => x.id === l.productId);
        p.stock -= l.qty;
    });

    db.orders.unshift(order);
    save();

    alert("Payment successful!\nOrder #" + order.id + "\nTotal: " + money(total));

    bill = [];
    customerSelect.value = "";
    renderAll();
});

/* ---------------- Products ---------------- */
function renderProductsTable() {
    if (db.products.length === 0) {
        productsTableBox.innerHTML = `<div class="empty">No products yet.</div>`;
        return;
    }
    productsTableBox.innerHTML = `
        <table class="data-table">
            <tr><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Actions</th></tr>
            ${db.products.map(p => `
                <tr data-id="${p.id}">
                    <td>${esc(p.name)}</td>
                    <td>${esc(p.category)}</td>
                    <td>${money(p.price)}</td>
                    <td>${p.stock}</td>
                    <td>
                        <button class="btn-small" data-act="edit">Edit</button>
                        <button class="btn-small btn-danger" data-act="delete">Delete</button>
                    </td>
                </tr>`).join("")}
        </table>`;
}

function askProduct(existing) {
    const name = prompt("Product name:", existing ? existing.name : "");
    if (name === null) return null;
    const category = prompt("Category:", existing ? existing.category : "");
    if (category === null) return null;
    const price = parseFloat(prompt("Price (Rs.):", existing ? existing.price : ""));
    const stock = parseInt(prompt("Stock quantity:", existing ? existing.stock : ""), 10);

    if (!name.trim() || isNaN(price) || price < 0 || isNaN(stock) || stock < 0) {
        alert("Please enter valid values.");
        return null;
    }
    return { name: name.trim(), category: category.trim() || "General", price, stock };
}

addProductBtn.addEventListener("click", () => {
    const data = askProduct();
    if (!data) return;
    db.products.push({ id: newId(), ...data });
    save();
    renderAll();
});

productsTableBox.addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const id = Number(btn.closest("tr").dataset.id);
    const product = db.products.find(p => p.id === id);

    if (btn.dataset.act === "edit") {
        const data = askProduct(product);
        if (!data) return;
        Object.assign(product, data);
    } else if (btn.dataset.act === "delete") {
        if (!confirm("Delete " + product.name + "?")) return;
        db.products = db.products.filter(p => p.id !== id);
        bill = bill.filter(l => l.productId !== id);
    }
    save();
    renderAll();
});

/* ---------------- Customers ---------------- */
function renderCustomersTable() {
    if (db.customers.length === 0) {
        customersTableBox.innerHTML = `<div class="empty">No customers yet.</div>`;
        return;
    }
    customersTableBox.innerHTML = `
        <table class="data-table">
            <tr><th>Name</th><th>Phone</th><th>Email</th><th>Actions</th></tr>
            ${db.customers.map(c => `
                <tr data-id="${c.id}">
                    <td>${esc(c.name)}</td>
                    <td>${esc(c.phone)}</td>
                    <td>${esc(c.email)}</td>
                    <td><button class="btn-small btn-danger" data-act="delete">Delete</button></td>
                </tr>`).join("")}
        </table>`;
}

addCustomerBtn.addEventListener("click", () => {
    const name = prompt("Customer name:");
    if (!name || !name.trim()) return;
    const phone = prompt("Phone number:") || "";
    const email = prompt("Email:") || "";
    db.customers.push({ id: newId(), name: name.trim(), phone: phone.trim(), email: email.trim() });
    save();
    renderAll();
});

customersTableBox.addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const id = Number(btn.closest("tr").dataset.id);
    const customer = db.customers.find(c => c.id === id);
    if (!confirm("Delete " + customer.name + "?")) return;
    db.customers = db.customers.filter(c => c.id !== id);
    save();
    renderAll();
});

/* ---------------- Orders ---------------- */
function renderOrdersTable() {
    if (db.orders.length === 0) {
        ordersTableBox.innerHTML = `<div class="empty">No orders yet.</div>`;
        return;
    }
    ordersTableBox.innerHTML = `
        <table class="data-table">
            <tr><th>Order</th><th>Date</th><th>Customer</th><th>Total</th><th>Status</th><th>Action</th></tr>
            ${db.orders.map(o => `
                <tr data-id="${o.id}">
                    <td>#${o.id}</td>
                    <td>${esc(o.date)}</td>
                    <td>${esc(o.customer)}</td>
                    <td>${money(o.total)}</td>
                    <td><span class="badge ${o.status.toLowerCase()}">${o.status}</span></td>
                    <td>${o.status === "Completed"
            ? `<button class="btn-small btn-danger" data-act="cancel">Cancel</button>`
            : ""}</td>
                </tr>`).join("")}
        </table>`;
}

ordersTableBox.addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const id = Number(btn.closest("tr").dataset.id);
    const order = db.orders.find(o => o.id === id);
    if (!confirm("Cancel order #" + id + "? Stock will be returned.")) return;

    order.items.forEach(item => {
        const p = db.products.find(x => x.id === item.productId);
        if (p) p.stock += item.qty;
    });
    order.status = "Cancelled";
    save();
    renderAll();
});

/* ---------------- Start ---------------- */
function renderAll() {
    renderProductGrid();
    renderBill();
    renderCustomerSelect();
    renderProductsTable();
    renderCustomersTable();
    renderOrdersTable();
}

renderAll();
showView("checkout");