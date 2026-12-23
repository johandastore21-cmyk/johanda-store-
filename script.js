// ==========================================
// 1. إعدادات Firebase لمتجر جوهندا ستور
// ==========================================
const firebaseConfig = {
    apiKey: "AIzaSyCinXXQtWTEZu_LMLljYw4l1k9ybKgImSs",
    authDomain: "johanda-store-ab0e3.firebaseapp.com",
    projectId: "johanda-store-ab0e3",
    storageBucket: "johanda-store-ab0e3.firebasestorage.app",
    messagingSenderId: "257847850177",
    appId: "1:257847850177:web:0d31d5864fe8f124421040"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

let products = [];
let coupons = [];
let orders = [];
let storeSettings = {
    vodafone: "01009426945",
    instapay: "01223638381",
    shippingCost: 40,
    freeShippingThreshold: 1500,
    marqueeText: "🌿 خامات قطنية 100% فاخرة منذ عام 1985  •  🚚 توصيل سريع داخل الإسماعيلية فقط  •  🎁 شحن مجاني للطلبات فوق 1500 ج.م  •  💳 الدفع عند الاستلام أو فودافون كاش / إنستاباي"
};

let wishlist = JSON.parse(localStorage.getItem("johanda_wishlist")) || [];
let recentlyViewed = JSON.parse(localStorage.getItem("johanda_recent")) || [];
let cart = [];
let currentCategory = "الكل";
let currentOrderFilter = "الكل";
let activeCoupon = null;
let editingProductId = null;
let lastGeneratedOrderId = "";
let activeView = "home";
let previousViewBeforeProduct = "home";
let initialOrdersLoaded = false;

let selectedProduct = null;
let selectedSize = "";
let selectedColor = "";
let selectedQty = 1;

const storeWhatsApp = "201025242470";
const adminPassword = "Mahmoudsamy1590201101191985";

// قاموس الألوان العربية لتحويلها لدوائر ألوان حقيقية تلقائياً
const COLOR_HEX_MAP = {
    "اسود": "#111111", "أسود": "#111111", "black": "#111111",
    "ابيض": "#ffffff", "أبيض": "#ffffff", "white": "#ffffff",
    "كشمير": "#d88ea0", "بينك": "#f48fb1", "وردي": "#f48fb1", "بمبي": "#f48fb1", "روز": "#e7a4b4",
    "نبيتي": "#7b112c", "عنابي": "#7b112c", "برجندي": "#800020",
    "احمر": "#d92b2b", "أحمر": "#d92b2b", "red": "#d92b2b",
    "زيتي": "#556b2f", "اخضر": "#1e7e34", "أخضر": "#1e7e34", "جنزاري": "#0f5c52", "نعناعي": "#7fd8be", "منت": "#7fd8be", "مينت": "#7fd8be", "بترولي": "#1b4f5c", "تيفاني": "#40b5ad",
    "كحلي": "#162a52", "navy": "#162a52",
    "ازرق": "#1e66d0", "أزرق": "#1e66d0", "سماوي": "#6ec1e4", "لبني": "#7ec8e3", "بيبي بلو": "#89cff0", "تركواز": "#30d5c8",
    "بيج": "#d9c3a5", "كريمي": "#f3e5ab", "اوف وايت": "#f8f4e3", "أوف وايت": "#f8f4e3",
    "جملي": "#b57c43", "بني": "#6b4226", "كافيه": "#9c7248", "شوكولاته": "#4e2a1e", "هافان": "#a6642b", "طوبي": "#a44a3f",
    "رمادي": "#808080", "رصاصي": "#7a7f85", "سيلفر": "#c0c0c0", "فضي": "#c0c0c0", "فحمي": "#36454f",
    "اصفر": "#f4c430", "أصفر": "#f4c430", "مستردة": "#d4a017", "مسطردة": "#d4a017", "دهبي": "#d4af37", "ذهبي": "#d4af37",
    "برتقالي": "#ef7a2d", "اورنج": "#ef7a2d", "أورنج": "#ef7a2d", "بطيخي": "#f47c7c", "خوخي": "#ffb09c", "سلمون": "#fa8072",
    "موف": "#8e44ad", "بنفسجي": "#6f42c1", "ليلكي": "#c8a2c8", "لافندر": "#b57edc", "باذنجاني": "#4a1942"
};

function resolveColorHex(name) {
    const clean = cleanOptionName(name).trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(clean)) return clean;
    const lower = clean.toLowerCase();
    if (COLOR_HEX_MAP[lower]) return COLOR_HEX_MAP[lower];
    for (const key in COLOR_HEX_MAP) {
        if (lower.includes(key)) return COLOR_HEX_MAP[key];
    }
    return "#cccccc";
}

function getProductImages(prod) {
    if (prod.images && prod.images.length > 0) return prod.images;
    if (prod.image) return [prod.image];
    return ["logo.png"];
}

function isItemOutOfStock(text) {
    if (!text) return false;
    return text.includes("نفد") || text.includes("نفذ") || text.includes("خلص");
}

function cleanOptionName(text) {
    if (!text) return "";
    return text.replace(/\(?\s*(نفد|نفذ|خلص|خلصان)\s*\)?/g, "").trim();
}

// ==========================================
// 2. ضغط الصور تلقائياً قبل الرفع إلى Firestore
// ==========================================
function compressImage(file, maxWidth = 700, quality = 0.65) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (e) => {
            const img = new Image();
            img.src = e.target.result;
            img.onload = () => {
                const canvas = document.createElement("canvas");
                let w = img.width, h = img.height;
                if (w > maxWidth) {
                    h = Math.round((h * maxWidth) / w);
                    w = maxWidth;
                }
                canvas.width = w;
                canvas.height = h;
                canvas.getContext("2d").drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL("image/jpeg", quality));
            };
            img.onerror = reject;
        };
        reader.onerror = reject;
    });
}

function readMultipleFiles(fileList) {
    const files = Array.from(fileList).slice(0, 4);
    return Promise.all(files.map(file => compressImage(file, 700, 0.65)));
}

function playNewOrderSound() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
    } catch (e) {}
}

// ==========================================
// 3. المزامنة الحية مع Firebase
// ==========================================
function startFirebaseListeners() {
    db.collection("products").orderBy("createdAt", "desc").onSnapshot(
        (snapshot) => {
            products = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            renderProducts();
            renderCurrentSubView();
            if (document.getElementById("admin-panel")?.style.display === "block") {
                refreshAdminDashboard();
            }
        },
        (error) => console.error("خطأ في جلب المنتجات:", error)
    );

    db.collection("coupons").onSnapshot(
        (snapshot) => {
            coupons = snapshot.docs.map(doc => ({ docId: doc.id, ...doc.data() }));
            if (document.getElementById("admin-panel")?.style.display === "block") {
                refreshAdminDashboard();
            }
        },
        (error) => console.error("خطأ في جلب الأكواد:", error)
    );

    db.collection("orders").orderBy("createdAt", "desc").onSnapshot(
        (snapshot) => {
            const isAdminOpen = document.getElementById("admin-panel")?.style.display === "block";
            if (initialOrdersLoaded && isAdminOpen) {
                const hasNewOrder = snapshot.docChanges().some(change => change.type === "added");
                if (hasNewOrder) {
                    playNewOrderSound();
                    showToast("🔔 وصل طلب جديد دلوقتي!");
                }
            }
            initialOrdersLoaded = true;
            orders = snapshot.docs.map(doc => ({ docId: doc.id, ...doc.data() }));
            if (isAdminOpen) {
                updateOrderStatsUI();
                renderAdminOrders();
            }
        },
        (error) => console.error("خطأ في جلب الطلبات:", error)
    );

    db.collection("settings").doc("payment").onSnapshot(
        (doc) => {
            if (doc.exists) {
                const d = doc.data();
                storeSettings = {
                    vodafone: d.vodafone || "01009426945",
                    instapay: d.instapay || "01223638381",
                    shippingCost: typeof d.shippingCost === "number" ? d.shippingCost : 40,
                    freeShippingThreshold: typeof d.freeShippingThreshold === "number" ? d.freeShippingThreshold : 1500,
                    marqueeText: d.marqueeText || storeSettings.marqueeText
                };
                applyStoreSettingsToUI();
                updateCartUI();
            }
        },
        (error) => console.error("خطأ في جلب الإعدادات:", error)
    );
}

function applyStoreSettingsToUI() {
    if (document.getElementById("vf-number-display")) document.getElementById("vf-number-display").innerText = storeSettings.vodafone;
    if (document.getElementById("ip-number-display")) document.getElementById("ip-number-display").innerText = storeSettings.instapay;
    const marquee = document.getElementById("marquee-track");
    if (marquee && storeSettings.marqueeText) {
        marquee.innerHTML = "";
        const span1 = document.createElement("span");
        span1.textContent = storeSettings.marqueeText;
        const span2 = document.createElement("span");
        span2.textContent = storeSettings.marqueeText;
        marquee.appendChild(span1);
        marquee.appendChild(span2);
    }
}

// ==========================================
// PWA & Load
// ==========================================
let deferredInstallPrompt = null;
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
}
window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const banner = document.getElementById("install-app-banner");
    if (banner && !sessionStorage.getItem("hide_install_banner")) banner.style.display = "flex";
});
function triggerAppInstall() {
    if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        deferredInstallPrompt.userChoice.then(() => {
            deferredInstallPrompt = null;
            document.getElementById("install-app-banner").style.display = "none";
        });
    } else {
        alert("لتثبيت التطبيق على الآيفون: اضغط على زر المشاركة (Share ⬆️) ثم اختر 'إضافة إلى الشاشة الرئيسية'.");
    }
}
function dismissInstallBanner() {
    document.getElementById("install-app-banner").style.display = "none";
    sessionStorage.setItem("hide_install_banner", "true");
}

function showSkeletonProducts() {
    const list = document.getElementById("products-list");
    if (!list || products.length > 0) return;
    let html = "";
    for (let i = 0; i < 6; i++) {
        html += `<div class="skeleton-card"><div class="skeleton-img"></div><div class="skeleton-line short"></div><div class="skeleton-line medium"></div><div class="skeleton-line short"></div></div>`;
    }
    list.innerHTML = html;
}
window.addEventListener("DOMContentLoaded", showSkeletonProducts);

window.addEventListener("load", () => {
    setTimeout(() => {
        const splash = document.getElementById("splash-screen");
        if (splash) splash.classList.add("hide-splash");
    }, 2200);

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
    if (isIOS && !isStandalone && !sessionStorage.getItem("hide_install_banner")) {
        const banner = document.getElementById("install-app-banner");
        if (banner) banner.style.display = "flex";
    }

    if (localStorage.getItem("johanda_dark_mode") === "true") {
        document.body.classList.add("dark-mode");
        const btn = document.getElementById("theme-toggle-btn");
        if (btn) btn.innerText = "☀️";
    }

    const savedCustomer = JSON.parse(localStorage.getItem("johanda_customer"));
    if (savedCustomer) {
        if (document.getElementById("cust-name")) document.getElementById("cust-name").value = savedCustomer.name || "";
        if (document.getElementById("cust-phone")) document.getElementById("cust-phone").value = savedCustomer.phone || "";
        if (document.getElementById("cust-address")) document.getElementById("cust-address").value = savedCustomer.address || "";
    }

    applyStoreSettingsToUI();
    startFirebaseListeners();
    updateCartUI();

    if (window.location.hash === "#admin") {
        switchView("admin");
    }
});

// ==========================================
// نظام الصفحات المستقلة
// ==========================================
function getHomeElements() {
    return [
        document.querySelector(".hero"),
        document.querySelector(".flash-sale-banner")?.parentElement,
        document.getElementById("shop-section"),
        document.querySelector("main.container"),
        document.getElementById("recent-section"),
        document.querySelector(".trust-section"),
        document.querySelector("footer")
    ].filter(Boolean);
}

function switchView(viewName) {
    activeView = viewName;
    const homeEls = getHomeElements();
    const allViews = document.querySelectorAll(".app-view");

    document.querySelectorAll(".bottom-nav button").forEach(b => b.classList.remove("active-nav"));
    const navBtn = document.getElementById(`nav-btn-${viewName}`);
    if (navBtn) navBtn.classList.add("active-nav");

    if (viewName === "home") {
        homeEls.forEach(el => {
            if (el.id === "recent-section") renderRecentlyViewed();
            else el.style.display = "";
        });
        allViews.forEach(v => v.classList.remove("active-view"));
    } else {
        homeEls.forEach(el => el.style.display = "none");
        allViews.forEach(v => v.classList.remove("active-view"));
        const target = document.getElementById(`view-${viewName}`);
        if (target) target.classList.add("active-view");

        if (viewName === "search") {
            renderSearchPage();
            setTimeout(() => document.getElementById("page-search-input")?.focus(), 250);
        } else if (viewName === "wishlist") {
            renderWishlistPage();
        } else if (viewName === "cart") {
            updateCartUI();
        }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function buildProductCardHTML(prod) {
    const isAvailable = prod.inStock !== false;
    const isFav = wishlist.includes(prod.id);
    const hasDiscount = prod.discountPrice && prod.discountPrice < prod.price;
    const finalPrice = hasDiscount ? prod.discountPrice : prod.price;
    const imgs = getProductImages(prod);

    let badgeHTML = "";
    if (!isAvailable) badgeHTML = `<span class="soldout-badge">نفدت الكمية</span>`;
    else if (hasDiscount) badgeHTML = `<span class="discount-badge">خصم خاص</span>`;

    const multiImgBadge = imgs.length > 1 ? `<span class="multi-img-badge">📸 ${imgs.length} صور</span>` : "";
    const priceHTML = hasDiscount
        ? `<span class="current-price">${finalPrice} ج.م</span> <span class="old-price">${prod.price} ج.م</span>`
        : `<span class="current-price">${finalPrice} ج.م</span>`;

    const actionButtonsHTML = isAvailable
        ? `<div class="card-btns-col">
               <button class="quick-add-btn" onclick="quickAddToCart(event, '${prod.id}')">⚡ أضف سريعاً</button>
               <button class="details-outline-btn">المقاسات والألوان 👕</button>
           </div>`
        : `<button class="disabled-btn">غير متوفر حالياً</button>`;

    return `
        <div class="product-card" onclick="openProductModal('${prod.id}')">
            ${badgeHTML}
            ${multiImgBadge}
            <button class="fav-card-btn" onclick="toggleWishlist(event, '${prod.id}')">
                ${isFav ? '❤️' : '🤍'}
            </button>
            <img src="${imgs[0]}" alt="${prod.name}" loading="lazy" decoding="async" style="${!isAvailable ? 'opacity:0.6;' : ''}">
            <div class="product-info">
                <span class="cat-tag">${prod.category}</span>
                <h3>${prod.name}</h3>
                <div class="price-box">${priceHTML}</div>
                ${actionButtonsHTML}
            </div>
        </div>
    `;
}

function renderSearchPage() {
    const list = document.getElementById("search-products-list");
    const q = (document.getElementById("page-search-input")?.value || "").toLowerCase().trim();
    const sortBy = document.getElementById("page-sort-select")?.value || "newest";
    if (!list) return;

    let filtered = products.filter(prod =>
        prod.name.toLowerCase().includes(q) ||
        (prod.desc && prod.desc.toLowerCase().includes(q)) ||
        (prod.category && prod.category.toLowerCase().includes(q))
    );

    if (sortBy === "low-price") filtered.sort((a, b) => (a.discountPrice || a.price) - (b.discountPrice || b.price));
    else if (sortBy === "high-price") filtered.sort((a, b) => (b.discountPrice || b.price) - (a.discountPrice || a.price));

    if (filtered.length === 0) {
        list.innerHTML = "<p style='grid-column:1/-1; text-align:center; padding:30px; color:#666;'>مفيش منتجات مطابقة لبحثك حالياً.</p>";
        return;
    }
    list.innerHTML = filtered.map(buildProductCardHTML).join("");
}

function renderWishlistPage() {
    const list = document.getElementById("wishlist-products-list");
    const countEl = document.getElementById("page-fav-count");
    if (!list) return;

    const favProds = products.filter(p => wishlist.includes(p.id));
    if (countEl) countEl.innerText = favProds.length;

    if (favProds.length === 0) {
        list.innerHTML = "<p style='grid-column:1/-1; text-align:center; padding:40px 15px; color:#666;'>❤️ لسه مأضفتش أي منتج للمفضلة.<br>اضغط على علامة القلب على أي منتج عشان يتحفظ هنا!</p>";
        return;
    }
    list.innerHTML = favProds.map(buildProductCardHTML).join("");
}

function renderCurrentSubView() {
    if (activeView === "search") renderSearchPage();
    if (activeView === "wishlist") renderWishlistPage();
}

// ==========================================
// الدخول السري للأونر (8 ضغطات متتالية على اللوجو)
// ==========================================
let logoTapCount = 0;
let logoTapTimer;
function secretLogoTap() {
    logoTapCount++;
    clearTimeout(logoTapTimer);
    if (logoTapCount >= 8) {
        logoTapCount = 0;
        switchView("admin");
    } else {
        logoTapTimer = setTimeout(() => { logoTapCount = 0; }, 2500);
    }
}

function toggleDarkMode() {
    document.body.classList.toggle("dark-mode");
    const isDark = document.body.classList.contains("dark-mode");
    localStorage.setItem("johanda_dark_mode", isDark);
    document.getElementById("theme-toggle-btn").innerText = isDark ? "☀️" : "🌙";
}

const liveSalesMessages = [
    "أميرة من الشيخ زايد طلبت بيجامة قطن شتوي منذ دقيقتين",
    "نورهان من السلطان حسين طلبت ترنج قطيفة زيتي الآن",
    "سارة من أرض الجمعيات طلبت روب شتوي فرو ناعم",
    "هدير من حي السلام طلبت طقم قطن 3 قطع منذ 5 دقائق",
    "محمد من التمليك طلب بيجامة رجالي قطن 100%"
];
let liveSaleIndex = 0;
setInterval(() => {
    const popup = document.getElementById("live-sale-popup");
    const textEl = document.getElementById("live-sale-text");
    if (popup && textEl) {
        textEl.innerText = liveSalesMessages[liveSaleIndex];
        popup.classList.add("show");
        liveSaleIndex = (liveSaleIndex + 1) % liveSalesMessages.length;
        setTimeout(() => popup.classList.remove("show"), 4200);
    }
}, 18000);

let flashSeconds = (4 * 3600) + (45 * 60) + 30;
setInterval(() => {
    if (flashSeconds <= 0) flashSeconds = 5 * 3600;
    flashSeconds--;
    if (document.getElementById("t-hours")) {
        document.getElementById("t-hours").innerText = String(Math.floor(flashSeconds / 3600)).padStart(2, "0");
        document.getElementById("t-mins").innerText = String(Math.floor((flashSeconds % 3600) / 60)).padStart(2, "0");
        document.getElementById("t-secs").innerText = String(flashSeconds % 60).padStart(2, "0");
    }
}, 1000);

let toastTimeout;
function showToast(text) {
    const toast = document.getElementById("toast-box");
    if (!toast) return;
    document.getElementById("toast-msg").innerText = text;
    toast.classList.add("show");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove("show"), 3000);
}
function hideToast() { document.getElementById("toast-box")?.classList.remove("show"); }

function openQuickWhatsApp() {
    const msg = "أهلاً جوهندا ستور 🌿، كنت حابب أستفسر عن تشكيلة الملابس المتاحة في الإسماعيلية.";
    window.open(`https://wa.me/${storeWhatsApp}?text=${encodeURIComponent(msg)}`, "_blank");
}

function toggleWishlist(event, id) {
    event.stopPropagation();
    if (wishlist.includes(id)) wishlist = wishlist.filter(item => item !== id);
    else wishlist.push(id);
    localStorage.setItem("johanda_wishlist", JSON.stringify(wishlist));
    updateFavCount();
    renderProducts();
    renderCurrentSubView();
}

function updateFavCount() {
    if (products.length > 0) {
        const validWishlist = wishlist.filter(id => products.some(p => p.id === id));
        if (validWishlist.length !== wishlist.length) {
            wishlist = validWishlist;
            localStorage.setItem("johanda_wishlist", JSON.stringify(wishlist));
        }
    }
    const navFav = document.getElementById("nav-fav-count");
    if (navFav) navFav.innerText = wishlist.length;
    const pageFav = document.getElementById("page-fav-count");
    if (pageFav) pageFav.innerText = wishlist.length;
}

function addToRecentlyViewed(id) {
    recentlyViewed = recentlyViewed.filter(item => item !== id);
    recentlyViewed.unshift(id);
    if (recentlyViewed.length > 6) recentlyViewed.pop();
    localStorage.setItem("johanda_recent", JSON.stringify(recentlyViewed));
    renderRecentlyViewed();
}

function clearRecentlyViewed() {
    recentlyViewed = [];
    localStorage.removeItem("johanda_recent");
    renderRecentlyViewed();
}

function renderRecentlyViewed() {
    const section = document.getElementById("recent-section");
    const list = document.getElementById("recent-list");
    if (!section || !list) return;

    const validProducts = recentlyViewed.map(id => products.find(p => p.id === id)).filter(Boolean);
    if (validProducts.length === 0 || activeView !== "home") {
        section.style.display = "none";
        return;
    }

    section.style.display = "block";
    list.innerHTML = validProducts.map(prod => {
        const imgs = getProductImages(prod);
        const price = prod.discountPrice || prod.price;
        return `
            <div class="recent-card" onclick="openProductModal('${prod.id}')">
                <img src="${imgs[0]}" alt="${prod.name}" loading="lazy" decoding="async">
                <div class="recent-card-info">
                    <h4>${prod.name}</h4>
                    <span>${price} ج.م</span>
                </div>
            </div>
        `;
    }).join("");
}

function quickAddToCart(event, id) {
    event.stopPropagation();
    const prod = products.find(p => p.id === id);
    if (!prod || prod.inStock === false) return;

    const firstAvailableSize = (prod.sizes || ["Standard"]).find(s => !isItemOutOfStock(s));
    if (!firstAvailableSize) return showToast("❌ عذراً، جميع المقاسات نفدت حالياً!");
    const defaultSize = cleanOptionName(firstAvailableSize);

    let defaultColor = "";
    if (prod.colors && prod.colors.length > 0) {
        const firstAvailableColor = prod.colors.find(c => !isItemOutOfStock(c));
        if (!firstAvailableColor) return showToast("❌ عذراً، جميع الألوان نفدت حالياً!");
        defaultColor = cleanOptionName(firstAvailableColor);
    }

    const finalPrice = (prod.discountPrice && prod.discountPrice < prod.price) ? prod.discountPrice : prod.price;
    const existing = cart.find(item => item.id === prod.id && item.size === defaultSize && item.color === defaultColor);
    if (existing) existing.qty += 1;
    else cart.push({ id: prod.id, name: prod.name, size: defaultSize, color: defaultColor, qty: 1, price: finalPrice });

    updateCartUI();
    showToast(`⚡ أُضيف "${prod.name}" (${defaultSize}) لعربة التسوق!`);
}

function renderProducts() {
    updateFavCount();
    renderRecentlyViewed();
    const list = document.getElementById("products-list");
    if (!list) return;

    let filtered = products.filter(prod => {
        if (currentCategory === "عروض") return prod.discountPrice && prod.discountPrice < prod.price;
        if (currentCategory !== "الكل") return prod.category === currentCategory;
        return true;
    });

    if (filtered.length === 0) {
        list.innerHTML = "<p style='grid-column: 1/-1; text-align:center; padding:30px; color:#666;'>لا توجد منتجات في هذا القسم حالياً.</p>";
        return;
    }
    list.innerHTML = filtered.map(buildProductCardHTML).join("");
}

function selectCategory(cat, btnElement) {
    currentCategory = cat;
    document.querySelectorAll(".cat-btn").forEach(btn => btn.classList.remove("active"));
    btnElement.classList.add("active");
    renderProducts();
}

// ==========================================
// صفحة تفاصيل المنتج المستقلة + دوائر الألوان
// ==========================================
function toggleSizeGuide() {
    const box = document.getElementById("size-guide-box");
    box.style.display = box.style.display === "none" ? "block" : "none";
}

function shareProductWhatsApp() {
    if (!selectedProduct) return;
    const price = selectedProduct.discountPrice || selectedProduct.price;
    const text = `شوفي الموديل التحفة ده من *جوهندا ستور* 🌿:\n*${selectedProduct.name}*\nالسعر: ${price} ج.م\nالمقاسات المتاحة: ${(selectedProduct.sizes || []).join(" - ")}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
}

function switchGalleryImage(index, total, src, thumbEl) {
    document.getElementById("detail-img").src = src;
    document.getElementById("gallery-counter").innerText = `${index + 1} / ${total}`;
    document.querySelectorAll(".thumb-img").forEach(t => t.classList.remove("active"));
    if (thumbEl) thumbEl.classList.add("active");
}

function openProductModal(id) {
    selectedProduct = products.find(p => p.id === id);
    if (!selectedProduct) return;

    if (activeView !== "product") {
        previousViewBeforeProduct = activeView || "home";
    }
    addToRecentlyViewed(id);

    const isAvailable = selectedProduct.inStock !== false;
    selectedQty = 1;
    const imgs = getProductImages(selectedProduct);
    document.getElementById("detail-img").src = imgs[0];

    const headerTitle = document.getElementById("detail-header-title");
    if (headerTitle) headerTitle.innerText = selectedProduct.name;

    const counterEl = document.getElementById("gallery-counter");
    const thumbsBox = document.getElementById("detail-thumbs");
    if (imgs.length > 1) {
        counterEl.style.display = "inline-block";
        counterEl.innerText = `1 / ${imgs.length}`;
        thumbsBox.style.display = "flex";
        thumbsBox.innerHTML = imgs.map((src, idx) =>
            `<img src="${src}" loading="lazy" decoding="async" class="thumb-img ${idx === 0 ? 'active' : ''}" onclick="switchGalleryImage(${idx}, ${imgs.length}, '${src}', this)">`
        ).join("");
    } else {
        counterEl.style.display = "none";
        thumbsBox.style.display = "none";
    }

    document.getElementById("size-guide-box").style.display = "none";
    document.getElementById("detail-cat").innerText = selectedProduct.category;
    document.getElementById("detail-name").innerText = selectedProduct.name;
    document.getElementById("detail-desc").innerText = selectedProduct.desc || "خامة قطنية فاخرة من جوهندا ستور.";
    document.getElementById("detail-qty").innerText = selectedQty;

    const hasDiscount = selectedProduct.discountPrice && selectedProduct.discountPrice < selectedProduct.price;
    const finalPrice = hasDiscount ? selectedProduct.discountPrice : selectedProduct.price;
    document.getElementById("detail-price-box").innerHTML = hasDiscount
        ? `<span class="current-price">${finalPrice} ج.م</span> <span class="old-price">${selectedProduct.price} ج.م</span>`
        : `<span class="current-price">${finalPrice} ج.م</span>`;

    // الألوان كدوائر ألوان حقيقية
    const colorsSection = document.getElementById("detail-colors-section");
    const colorsBox = document.getElementById("detail-colors");
    const colorLabel = document.getElementById("selected-color-label");
    colorsBox.innerHTML = "";

    if (selectedProduct.colors && selectedProduct.colors.length > 0) {
        colorsSection.style.display = "block";
        selectedColor = "";
        let firstSet = false;
        selectedProduct.colors.forEach((col) => {
            const isOut = isItemOutOfStock(col);
            const cleanName = cleanOptionName(col);
            const hex = resolveColorHex(cleanName);
            const safeName = cleanName.replace(/'/g, "");
            if (!isOut && !firstSet) {
                selectedColor = cleanName;
                firstSet = true;
                if (colorLabel) colorLabel.innerText = cleanName;
                colorsBox.innerHTML += `<button type="button" class="color-swatch selected" style="background-color:${hex};" title="${cleanName}" aria-label="${cleanName}" onclick="chooseColor('${safeName}', this)"></button>`;
            } else if (isOut) {
                colorsBox.innerHTML += `<button type="button" class="color-swatch out-of-stock" style="background-color:${hex};" title="${cleanName} (نفد)" disabled></button>`;
            } else {
                colorsBox.innerHTML += `<button type="button" class="color-swatch" style="background-color:${hex};" title="${cleanName}" aria-label="${cleanName}" onclick="chooseColor('${safeName}', this)"></button>`;
            }
        });
    } else {
        colorsSection.style.display = "none";
        selectedColor = "";
        if (colorLabel) colorLabel.innerText = "";
    }

    // المقاسات
    const sizesBox = document.getElementById("detail-sizes");
    sizesBox.innerHTML = "";
    selectedSize = "";
    let firstSizeSet = false;
    (selectedProduct.sizes || ["Standard"]).forEach((sz) => {
        const isOut = isItemOutOfStock(sz);
        const cleanSize = cleanOptionName(sz);
        if (!isOut && !firstSizeSet) {
            selectedSize = cleanSize;
            firstSizeSet = true;
            sizesBox.innerHTML += `<button class="size-chip sz-chip selected" onclick="chooseSize('${cleanSize}', this)">${cleanSize}</button>`;
        } else if (isOut) {
            sizesBox.innerHTML += `<button class="size-chip sz-chip out-of-stock" disabled>${cleanSize} (نفد)</button>`;
        } else {
            sizesBox.innerHTML += `<button class="size-chip sz-chip" onclick="chooseSize('${cleanSize}', this)">${cleanSize}</button>`;
        }
    });

    const addBtn = document.getElementById("detail-add-btn");
    const hasAnySize = selectedSize !== "";
    const hasAnyColor = !(selectedProduct.colors && selectedProduct.colors.length > 0) || selectedColor !== "";

    if (isAvailable && hasAnySize && hasAnyColor) {
        addBtn.disabled = false;
        addBtn.style.background = "var(--primary-green)";
        addBtn.innerText = "أضف إلى عربة التسوق 🛒";
    } else {
        addBtn.disabled = true;
        addBtn.style.background = "#999";
        addBtn.innerText = "نفدت الكمية حالياً";
    }

    const oldNotify = document.getElementById("notify-stock-btn");
    if (oldNotify) oldNotify.remove();
    const hasOutSize = (selectedProduct.sizes || []).some(s => isItemOutOfStock(s));
    const hasOutColor = (selectedProduct.colors || []).some(c => isItemOutOfStock(c));
    if (!isAvailable || hasOutSize || hasOutColor) {
        const btn = document.createElement("button");
        btn.id = "notify-stock-btn";
        btn.className = "notify-stock-btn";
        btn.innerText = "🔔 بلغني على واتساب لما المقاس/اللون يتوفر";
        btn.onclick = () => {
            const msg = `أهلاً جوهندا ستور 🌿، يا ريت تبلغوني لما المنتج ده يتوفر بكل مقاساته وألوانه:\n*${selectedProduct.name}*`;
            window.open(`https://wa.me/${storeWhatsApp}?text=${encodeURIComponent(msg)}`, "_blank");
        };
        addBtn.insertAdjacentElement("afterend", btn);
    }

    switchView("product");
}

function goBackFromProduct() {
    switchView(previousViewBeforeProduct || "home");
}
function closeProductModal() { goBackFromProduct(); }

function openLightbox(src) {
    const lb = document.getElementById("image-lightbox");
    const img = document.getElementById("lightbox-img");
    if (!lb || !img || !src) return;
    img.src = src;
    lb.classList.add("show");
}
function closeLightbox() { document.getElementById("image-lightbox")?.classList.remove("show"); }
document.addEventListener("click", (e) => {
    if (e.target && e.target.id === "detail-img") openLightbox(e.target.src);
});

function scrollToTop() { window.scrollTo({ top: 0, behavior: "smooth" }); }
window.addEventListener("scroll", () => {
    const btn = document.getElementById("back-to-top-btn");
    if (btn) btn.classList.toggle("show", window.scrollY > 350);
});

function chooseColor(color, el) {
    selectedColor = color;
    document.querySelectorAll(".color-swatch").forEach(c => c.classList.remove("selected"));
    el.classList.add("selected");
    const colorLabel = document.getElementById("selected-color-label");
    if (colorLabel) colorLabel.innerText = color;
}
function chooseSize(size, el) {
    selectedSize = size;
    document.querySelectorAll(".sz-chip").forEach(c => c.classList.remove("selected"));
    el.classList.add("selected");
}
function changeQty(delta) {
    selectedQty = Math.max(1, selectedQty + delta);
    document.getElementById("detail-qty").innerText = selectedQty;
}

function confirmAddToCart() {
    if (!selectedProduct || selectedProduct.inStock === false || !selectedSize) return;
    const finalPrice = (selectedProduct.discountPrice && selectedProduct.discountPrice < selectedProduct.price) ? selectedProduct.discountPrice : selectedProduct.price;
    const existing = cart.find(item => item.id === selectedProduct.id && item.size === selectedSize && item.color === selectedColor);
    if (existing) existing.qty += selectedQty;
    else cart.push({ id: selectedProduct.id, name: selectedProduct.name, size: selectedSize, color: selectedColor, qty: selectedQty, price: finalPrice });
    updateCartUI();
    showToast(`✅ تمت إضافة "${selectedProduct.name}" لعربة التسوق!`);
}

// ==========================================
// عربة التسوق
// ==========================================
function toggleCart() { switchView("cart"); }

function selectPaymentMethod(methodName, cardId) {
    document.getElementById("payment-method").value = methodName;
    document.querySelectorAll(".pay-option-card").forEach(c => c.classList.remove("active"));
    document.getElementById(cardId).classList.add("active");
    document.getElementById("vf-info-box").style.display = (cardId === "opt-vf") ? "block" : "none";
    document.getElementById("ip-info-box").style.display = (cardId === "opt-ip") ? "block" : "none";
}

function copyPaymentAccount(type) {
    const num = type === "vf" ? storeSettings.vodafone : storeSettings.instapay;
    navigator.clipboard.writeText(num);
    showToast(`📋 تم نسخ الرقم: ${num}`);
}

function changeCartItemQty(index, delta) {
    if (!cart[index]) return;
    cart[index].qty += delta;
    if (cart[index].qty <= 0) cart.splice(index, 1);
    updateCartUI();
}

function applyPromoCode() {
    const codeInput = document.getElementById("promo-input").value.trim().toUpperCase();
    const msg = document.getElementById("promo-msg");
    const found = coupons.find(c => c.code === codeInput);
    if (found) {
        activeCoupon = found;
        msg.style.color = "var(--primary-green)";
        msg.innerText = found.type === "percent" ? `✅ تم تطبيق خصم ${found.value}% بنجاح!` : `✅ تم تطبيق خصم ${found.value} ج.م بنجاح!`;
    } else {
        activeCoupon = null;
        msg.style.color = "#d93838";
        msg.innerText = "❌ كود الخصم غير صحيح أو منتهي.";
    }
    updateCartUI();
}

function updateCartUI() {
    const totalCount = cart.reduce((sum, item) => sum + item.qty, 0);
    if (document.getElementById("cart-count")) document.getElementById("cart-count").innerText = totalCount;
    const navCart = document.getElementById("nav-cart-count");
    if (navCart) navCart.innerText = totalCount;

    const cartItemsDiv = document.getElementById("cart-items");
    if (!cartItemsDiv) return;
    cartItemsDiv.innerHTML = "";
    let subtotal = 0;

    if (cart.length === 0) {
        cartItemsDiv.innerHTML = "<p style='text-align:center; color:#777; padding:12px;'>عربة التسوق فارغة حالياً</p>";
    }

    cart.forEach((item, index) => {
        const itemTotal = item.price * item.qty;
        subtotal += itemTotal;
        const colorText = item.color ? ` | اللون: ${item.color}` : "";
        cartItemsDiv.innerHTML += `
            <div class="cart-item">
                <div>
                    <strong>${item.name}</strong><br>
                    <small>المقاس: ${item.size}${colorText}</small><br>
                    <div class="cart-qty-controls">
                        <button onclick="changeCartItemQty(${index}, -1)">-</button>
                        <strong>${item.qty}</strong>
                        <button onclick="changeCartItemQty(${index}, 1)">+</button>
                    </div>
                </div>
                <div style="text-align:left;">
                    <strong>${itemTotal} ج.م</strong><br>
                    <button onclick="removeFromCart(${index})" style="color:#d93838; border:none; background:none; cursor:pointer; font-size:11px; margin-top:4px;">حذف ✖</button>
                </div>
            </div>
        `;
    });

    let shippingCost = subtotal > 0 ? storeSettings.shippingCost : 0;
    const freeLimit = storeSettings.freeShippingThreshold || 1500;
    const freeShipBanner = document.getElementById("free-ship-banner");
    const progressFill = document.getElementById("ship-progress-fill");
    if (progressFill) progressFill.style.width = Math.min(100, Math.round((subtotal / freeLimit) * 100)) + "%";

    if (freeShipBanner) {
        if (subtotal >= freeLimit) {
            shippingCost = 0;
            freeShipBanner.style.color = "#154726";
            freeShipBanner.innerText = "🎉 مبروك! حصلت على توصيل مجاني داخل الإسماعيلية!";
        } else if (subtotal > 0) {
            freeShipBanner.style.color = "#92400e";
            freeShipBanner.innerText = `🚚 أضف منتجات بـ ${freeLimit - subtotal} ج.م فقط للحصول على توصيل مجاني!`;
        } else {
            freeShipBanner.innerText = `🚚 توصيل مجاني داخل الإسماعيلية للطلبات فوق ${freeLimit} ج.م`;
        }
    }

    let discount = 0;
    if (activeCoupon && subtotal > 0) {
        discount = activeCoupon.type === "percent" ? Math.round((subtotal * activeCoupon.value) / 100) : activeCoupon.value;
        if (discount > subtotal) discount = subtotal;
    }

    document.getElementById("cart-subtotal").innerText = subtotal;
    document.getElementById("cart-shipping").innerText = subtotal === 0 ? "0 ج.م" : (shippingCost === 0 ? "مجاني 🎉" : `${shippingCost} ج.م`);

    const discountRow = document.getElementById("discount-row");
    if (discount > 0) {
        discountRow.style.display = "flex";
        document.getElementById("discount-amount").innerText = discount;
    } else discountRow.style.display = "none";

    const finalTotal = Math.max(0, subtotal + shippingCost - discount);
    document.getElementById("cart-total").innerText = finalTotal;
    if (document.getElementById("vf-amount-due")) document.getElementById("vf-amount-due").innerText = finalTotal;
    if (document.getElementById("ip-amount-due")) document.getElementById("ip-amount-due").innerText = finalTotal;
}

function removeFromCart(index) { cart.splice(index, 1); updateCartUI(); }

function sendOrderToWhatsApp() {
    if (cart.length === 0) return alert("عربة التسوق فارغة!");
    const name = document.getElementById("cust-name").value.trim();
    const phone = document.getElementById("cust-phone").value.trim();
    const address = document.getElementById("cust-address").value.trim();
    const payMethod = document.getElementById("payment-method").value;
    if (!name || !phone || !address) return alert("من فضلك املأ جميع بيانات التوصيل!");

    localStorage.setItem("johanda_customer", JSON.stringify({ name, phone, address }));
    lastGeneratedOrderId = `#JH-${Math.floor(1000 + Math.random() * 9000)}`;

    let message = `🛍️ *طلب جديد من متجر جوهندا ستور*\n🧾 *رقم الطلب:* ${lastGeneratedOrderId}\n\n👤 *الاسم:* ${name}\n📱 *الموبايل:* ${phone}\n🏙️ *النطاق:* داخل الإسماعيلية\n📍 *العنوان:* ${address}\n💳 *طريقة الدفع:* ${payMethod}\n\n📋 *تفاصيل الطلب:*\n`;
    let receiptItemsHTML = "";
    cart.forEach((item, i) => {
        const colInfo = item.color ? ` - لون: ${item.color}` : "";
        message += `${i + 1}. ${item.name} (مقاس: ${item.size}${colInfo}) × ${item.qty} = ${item.price * item.qty} ج.م\n`;
        receiptItemsHTML += `• ${item.name} (${item.size}${colInfo}) × ${item.qty}<br>`;
    });

    const shippingText = document.getElementById("cart-shipping").innerText;
    message += `\n🚚 *التوصيل:* ${shippingText}`;
    if (activeCoupon) message += `\n🎟️ *كود الخصم:* ${activeCoupon.code}`;
    const finalTotal = document.getElementById("cart-total").innerText;
    message += `\n💰 *الإجمالي النهائي المطلوب:* ${finalTotal} ج.م`;

    db.collection("orders").add({
        orderId: lastGeneratedOrderId,
        customerName: name,
        phone,
        address,
        paymentMethod: payMethod,
        items: cart,
        total: Number(finalTotal),
        status: "جديد",
        coupon: activeCoupon ? activeCoupon.code : null,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(() => {});

    document.getElementById("receipt-order-id").innerText = lastGeneratedOrderId;
    document.getElementById("receipt-details").innerHTML = `
        <strong>👤 العميل:</strong> ${name} (${phone})<br>
        <strong>📍 العنوان:</strong> ${address}<br>
        <strong>💳 الدفع:</strong> ${payMethod}<br>
        <hr style="margin:6px 0; border-color:var(--border-color);">
        <strong>📋 الأصناف:</strong><br>${receiptItemsHTML}
        <hr style="margin:6px 0; border-color:var(--border-color);">
        <strong>💰 الإجمالي النهائي:</strong> <span style="color:var(--primary-green); font-weight:800;">${finalTotal} ج.م</span>
    `;
    document.getElementById("receipt-modal").style.display = "block";
    cart = [];
    updateCartUI();
    window.open(`https://wa.me/${storeWhatsApp}?text=${encodeURIComponent(message)}`, "_blank");
}

function copyOrderId() {
    navigator.clipboard.writeText(lastGeneratedOrderId);
    showToast("📋 تم نسخ رقم الطلب: " + lastGeneratedOrderId);
}
function closeReceiptModal() {
    document.getElementById("receipt-modal").style.display = "none";
    switchView("home");
}

// ==========================================
// لوحة تحكم الأونر المستقلة
// ==========================================
function openAdminModal() { switchView("admin"); }
function closeAdminModal() { resetProductForm(); switchView("home"); }

function checkAdminPass() {
    if (document.getElementById("admin-pass").value === adminPassword) {
        document.getElementById("admin-login").style.display = "none";
        document.getElementById("admin-panel").style.display = "block";
        document.getElementById("admin-pass").value = "";
        refreshAdminDashboard();
    } else {
        alert("الرقم السري غير صحيح!");
    }
}

function logoutAdmin() {
    resetProductForm();
    document.getElementById("admin-panel").style.display = "none";
    document.getElementById("admin-login").style.display = "block";
    document.getElementById("admin-pass").value = "";
    showToast("🔒 تم تسجيل الخروج من لوحة الأدمن");
}

function switchAdminTab(tabId, btnElement) {
    document.querySelectorAll(".tab-content").forEach(tab => tab.style.display = "none");
    document.querySelectorAll(".tab-btn").forEach(btn => btn.classList.remove("active"));
    document.getElementById(tabId).style.display = "block";
    btnElement.classList.add("active");
}

function copyStoreLink() {
    const url = window.location.origin + window.location.pathname;
    navigator.clipboard.writeText(url);
    showToast("🔗 تم نسخ رابط المتجر بنجاح!");
}

function updateOrderStatsUI() {
    let doneTotal = 0;
    let pendingTotal = 0;
    orders.forEach(ord => {
        const amount = Number(ord.total) || 0;
        if (ord.status === "تم التوصيل") doneTotal += amount;
        else pendingTotal += amount;
    });
    const statOrders = document.getElementById("stat-total-orders");
    const statDone = document.getElementById("stat-revenue-done");
    const statPending = document.getElementById("stat-revenue-pending");
    if (statOrders) statOrders.innerText = orders.length;
    if (statDone) statDone.innerText = `${doneTotal} ج.م`;
    if (statPending) statPending.innerText = `${pendingTotal} ج.م`;
}

function refreshAdminDashboard() {
    document.getElementById("stat-total-products").innerText = products.length;
    document.getElementById("stat-active-offers").innerText = products.filter(p => p.discountPrice && p.discountPrice < p.price).length;
    document.getElementById("stat-coupons").innerText = coupons.length;
    updateOrderStatsUI();

    document.getElementById("admin-vf-num").value = storeSettings.vodafone;
    document.getElementById("admin-ip-num").value = storeSettings.instapay;
    document.getElementById("admin-ship-cost").value = storeSettings.shippingCost;
    document.getElementById("admin-free-ship").value = storeSettings.freeShippingThreshold;
    document.getElementById("admin-marquee-text").value = storeSettings.marqueeText;

    renderAdminProducts();
    renderAdminOrders();
    renderAdminCoupons();
}

function exportOrdersToCSV() {
    if (orders.length === 0) return alert("لا توجد طلبات لتصديرها حالياً!");
    const headers = ["رقم الطلب", "اسم العميل", "الموبايل", "العنوان", "طريقة الدفع", "الأصناف", "الإجمالي (ج.م)", "الحالة"];
    const rows = orders.map(ord => {
        const itemsStr = (ord.items || []).map(it => `${it.name} (${it.size}${it.color ? ' - ' + it.color : ''}) × ${it.qty}`).join(" | ");
        return [
            ord.orderId || "#JH",
            ord.customerName || "",
            ord.phone || "",
            ord.address || "",
            ord.paymentMethod || "",
            itemsStr,
            ord.total || 0,
            ord.status || "جديد"
        ].map(val => `"${String(val).replace(/"/g, '""')}"`).join(",");
    });

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `johanda-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast("📊 تم تصدير الطلبات لملف إكسل بنجاح!");
}

async function saveStoreSettings() {
    const vf = document.getElementById("admin-vf-num").value.trim();
    const ip = document.getElementById("admin-ip-num").value.trim();
    const ship = Number(document.getElementById("admin-ship-cost").value);
    const freeShip = Number(document.getElementById("admin-free-ship").value);
    const marquee = document.getElementById("admin-marquee-text").value.trim();

    if (!vf || !ip) return alert("اكتب رقم فودافون كاش ورقم إنستاباي!");

    try {
        await db.collection("settings").doc("payment").set({
            vodafone: vf,
            instapay: ip,
            shippingCost: isNaN(ship) ? 40 : ship,
            freeShippingThreshold: isNaN(freeShip) ? 1500 : freeShip,
            marqueeText: marquee || storeSettings.marqueeText
        });
        showToast("✅ تم حفظ جميع إعدادات المتجر بنجاح!");
    } catch (err) {
        alert("خطأ في حفظ الإعدادات: " + err.message);
    }
}

async function saveProductForm() {
    const name = document.getElementById("prod-name").value.trim();
    const category = document.getElementById("prod-category").value;
    const desc = document.getElementById("prod-desc").value.trim();
    const price = Number(document.getElementById("prod-price").value);
    const discountPrice = Number(document.getElementById("prod-discount").value) || null;
    const sizesStr = document.getElementById("prod-sizes").value.trim();
    const colorsStr = document.getElementById("prod-colors").value.trim();
    const imgInput = document.getElementById("prod-img");
    const saveBtn = document.getElementById("save-prod-btn");

    if (!name || !price || !sizesStr) return alert("من فضلك املأ اسم المنتج والسعر والمقاسات!");

    const sizesArray = sizesStr.split(",").map(s => s.trim()).filter(s => s);
    const colorsArray = colorsStr ? colorsStr.split(",").map(c => c.trim()).filter(c => c) : [];

    saveBtn.disabled = true;
    saveBtn.innerText = "جاري الحفظ أونلاين...";

    try {
        let uploadedImages = null;
        if (imgInput.files && imgInput.files.length > 0) uploadedImages = await readMultipleFiles(imgInput.files);

        if (editingProductId) {
            const oldProd = products.find(p => p.id === editingProductId);
            const oldImgs = oldProd ? getProductImages(oldProd) : ["logo.png"];
            await db.collection("products").doc(editingProductId).update({
                name, category, desc, price, discountPrice,
                sizes: sizesArray, colors: colorsArray, images: uploadedImages || oldImgs
            });
            showToast("✅ تم حفظ التعديلات أونلاين بنجاح!");
        } else {
            await db.collection("products").add({
                name, category, desc, price, discountPrice,
                sizes: sizesArray, colors: colorsArray, images: uploadedImages || ["logo.png"],
                inStock: true, createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            showToast("🎉 تم نشر المنتج الجديد في المتجر أونلاين!");
        }
        resetProductForm();
    } catch (err) {
        alert("حدث خطأ أثناء الحفظ: " + err.message);
    } finally {
        saveBtn.disabled = false;
    }
}

function editProduct(id) {
    const prod = products.find(p => p.id === id);
    if (!prod) return;
    editingProductId = id;
    document.getElementById("form-title").innerText = "✏️ تعديل المنتج: " + prod.name;
    document.getElementById("prod-name").value = prod.name;
    document.getElementById("prod-category").value = prod.category;
    document.getElementById("prod-desc").value = prod.desc || "";
    document.getElementById("prod-price").value = prod.price;
    document.getElementById("prod-discount").value = prod.discountPrice || "";
    document.getElementById("prod-sizes").value = (prod.sizes || []).join(", ");
    document.getElementById("prod-colors").value = prod.colors ? prod.colors.join(", ") : "";
    document.getElementById("save-prod-btn").innerText = "حفظ التعديلات ✅";
    document.getElementById("cancel-edit-btn").style.display = "block";
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetProductForm() {
    editingProductId = null;
    document.getElementById("form-title").innerText = "➕ إضافة منتج جديد";
    document.getElementById("prod-name").value = "";
    document.getElementById("prod-desc").value = "";
    document.getElementById("prod-price").value = "";
    document.getElementById("prod-discount").value = "";
    document.getElementById("prod-sizes").value = "";
    document.getElementById("prod-colors").value = "";
    document.getElementById("prod-img").value = "";
    document.getElementById("save-prod-btn").innerText = "حفظ ونشر المنتج";
    document.getElementById("cancel-edit-btn").style.display = "none";
}

async function toggleStock(id) {
    const prod = products.find(p => p.id === id);
    if (prod) await db.collection("products").doc(id).update({ inStock: prod.inStock === false ? true : false });
}

async function deleteProduct(id) {
    if (confirm("هل أنت متأكد من حذف هذا المنتج نهائياً؟")) await db.collection("products").doc(id).delete();
}

function renderAdminProducts() {
    const adminList = document.getElementById("admin-products-list");
    if (!adminList) return;
    const q = (document.getElementById("admin-prod-search")?.value || "").toLowerCase().trim();
    const sortBy = document.getElementById("admin-prod-sort")?.value || "newest";

    let listToShow = products.filter(p => p.name.toLowerCase().includes(q) || (p.category && p.category.toLowerCase().includes(q)));

    if (sortBy === "low-price") listToShow.sort((a, b) => (a.discountPrice || a.price) - (b.discountPrice || b.price));
    else if (sortBy === "high-price") listToShow.sort((a, b) => (b.discountPrice || b.price) - (a.discountPrice || a.price));
    else if (sortBy === "out-of-stock") listToShow.sort((a, b) => (a.inStock === false ? 0 : 1) - (b.inStock === false ? 0 : 1));

    adminList.innerHTML = "";
    if (listToShow.length === 0) {
        adminList.innerHTML = "<p style='color:#777; font-size:12px; padding:10px;'>لا توجد منتجات مطابقة.</p>";
        return;
    }
    listToShow.forEach(prod => {
        const isAvailable = prod.inStock !== false;
        const imgs = getProductImages(prod);
        adminList.innerHTML += `
            <div class="admin-item">
                <div class="admin-item-info">
                    <img src="${imgs[0]}" alt="" loading="lazy" decoding="async">
                    <div>
                        <strong>${prod.name}</strong><br>
                        <small>${prod.discountPrice || prod.price} ج.م | 📸 ${imgs.length} | ${isAvailable ? '🟢 متوفر' : '🔴 نفد'}</small>
                    </div>
                </div>
                <div class="admin-actions-btns">
                    <button class="mini-btn edit-btn" onclick="editProduct('${prod.id}')">تعديل</button>
                    <button class="mini-btn stock-btn" onclick="toggleStock('${prod.id}')">${isAvailable ? 'نفد' : 'توفر'}</button>
                    <button class="mini-btn del-btn" onclick="deleteProduct('${prod.id}')">حذف</button>
                </div>
            </div>
        `;
    });
}

function setOrderFilter(status, btnEl) {
    currentOrderFilter = status;
    document.querySelectorAll("#order-filter-bar .filter-chip").forEach(b => b.classList.remove("active"));
    if (btnEl) btnEl.classList.add("active");
    renderAdminOrders();
}

function messageCustomerWhatsApp(phone, name, orderId, status) {
    let cleanPhone = String(phone || "").replace(/\D/g, "");
    if (cleanPhone.startsWith("0")) cleanPhone = "2" + cleanPhone;
    else if (!cleanPhone.startsWith("20") && cleanPhone.length === 10) cleanPhone = "20" + cleanPhone;

    const msg = `أهلاً أ/ ${name} 🌿\nمعاك متجر *جوهندا ستور* بخصوص طلبك رقم *${orderId}*.\nحالة الطلب الحالية: *${status}*.\nلو عندك أي استفسار إحنا تحت أمرك!`;
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, "_blank");
}

function renderAdminOrders() {
    updateOrderStatsUI();
    const list = document.getElementById("admin-orders-list");
    if (!list) return;

    const q = (document.getElementById("admin-order-search")?.value || "").toLowerCase().trim();
    const filteredOrders = orders.filter(ord => {
        const status = ord.status || "جديد";
        const matchStatus = currentOrderFilter === "الكل" || status === currentOrderFilter;
        const matchSearch = !q ||
            (ord.orderId && ord.orderId.toLowerCase().includes(q)) ||
            (ord.customerName && ord.customerName.toLowerCase().includes(q)) ||
            (ord.phone && String(ord.phone).includes(q));
        return matchStatus && matchSearch;
    });

    if (filteredOrders.length === 0) {
        list.innerHTML = "<p style='color:#777; font-size:12px; padding:10px;'>لا توجد طلبات مطابقة حالياً.</p>";
        return;
    }

    list.innerHTML = filteredOrders.map(ord => {
        const status = ord.status || "جديد";
        const safeName = (ord.customerName || "").replace(/'/g, "");
        const safeOrderId = (ord.orderId || "#JH").replace(/'/g, "");
        const itemsText = (ord.items || []).map(it => `• ${it.name} (${it.size}${it.color ? ' - ' + it.color : ''}) × ${it.qty}`).join("<br>");
        return `
            <div class="order-card-admin">
                <div class="order-card-top">
                    <strong>${ord.orderId || '#JH'}</strong>
                    <div style="display:flex; gap:6px; align-items:center;">
                        <select class="order-status-select" onchange="updateOrderStatus('${ord.docId}', this.value)">
                            <option value="جديد" ${status === 'جديد' ? 'selected' : ''}>🟡 جديد</option>
                            <option value="جاري التوصيل" ${status === 'جاري التوصيل' ? 'selected' : ''}>🚚 جاري التوصيل</option>
                            <option value="تم التوصيل" ${status === 'تم التوصيل' ? 'selected' : ''}>✅ تم التوصيل</option>
                        </select>
                        <button class="mini-btn del-btn" onclick="deleteOrder('${ord.docId}')">حذف</button>
                    </div>
                </div>
                <div><strong>👤 العميل:</strong> ${ord.customerName} (${ord.phone})</div>
                <div><strong>📍 العنوان:</strong> ${ord.address}</div>
                <div><strong>💳 الدفع:</strong> ${ord.paymentMethod}</div>
                <div style="margin:4px 0;">${itemsText}</div>
                <div><strong>💰 الإجمالي:</strong> ${ord.total} ج.م</div>
                <button type="button" class="order-wa-btn" onclick="messageCustomerWhatsApp('${ord.phone}', '${safeName}', '${safeOrderId}', '${status}')">
                    💬 واتساب العميل
                </button>
            </div>
        `;
    }).join("");
}

async function updateOrderStatus(docId, status) {
    await db.collection("orders").doc(docId).update({ status });
    showToast("✅ تم تحديث حالة الطلب!");
}

async function deleteOrder(docId) {
    if (confirm("هل أنت متأكد من حذف هذا الطلب؟")) {
        await db.collection("orders").doc(docId).delete();
    }
}

async function addCoupon() {
    const code = document.getElementById("coupon-code").value.trim().toUpperCase();
    const type = document.getElementById("coupon-type").value;
    const value = Number(document.getElementById("coupon-value").value);
    if (!code || !value) return alert("اكتب اسم الكود وقيمة الخصم!");
    try {
        await db.collection("coupons").doc(code).set({ code, type, value });
        document.getElementById("coupon-code").value = "";
        document.getElementById("coupon-value").value = "";
        showToast("🎟️ تم تفعيل كود الخصم أونلاين بنجاح!");
    } catch (err) {
        alert("خطأ في إضافة الكود: " + err.message);
    }
}

async function deleteCoupon(code) { await db.collection("coupons").doc(code).delete(); }

function renderAdminCoupons() {
    const list = document.getElementById("admin-coupons-list");
    if (!list) return;
    list.innerHTML = "";
    if (coupons.length === 0) {
        list.innerHTML = "<p style='color:#777; font-size:12px;'>لا توجد أكواد خصم نشطة.</p>";
        return;
    }
    coupons.forEach(c => {
        const desc = c.type === "percent" ? `خصم ${c.value}%` : `خصم ${c.value} ج.م`;
        list.innerHTML += `
            <div class="admin-item">
                <div><strong>${c.code}</strong> — <small>${desc}</small></div>
                <button class="mini-btn del-btn" onclick="deleteCoupon('${c.code}')">حذف</button>
            </div>
        `;
    });
}
