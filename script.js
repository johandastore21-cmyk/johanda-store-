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

// البيانات الأساسية (بتتحدث لحظياً من Firebase)
let products = [];
let coupons = [];
let paymentSettings = {
    vodafone: "01009426945",
    instapay: "01223638381"
};

let wishlist = JSON.parse(localStorage.getItem("johanda_wishlist")) || [];
let recentlyViewed = JSON.parse(localStorage.getItem("johanda_recent")) || [];
let cart = [];
let currentCategory = "الكل";
let activeCoupon = null;
let editingProductId = null;
let lastGeneratedOrderId = "";

// متغيرات نافذة تفاصيل المنتج
let selectedProduct = null;
let selectedSize = "";
let selectedColor = "";
let selectedQty = 1;

// إعدادات المتجر
const storeWhatsApp = "201025242470";
const adminPassword = "Mahmoudsamy1590201101191985";
const ISMAILIA_SHIPPING_COST = 40;
const FREE_SHIPPING_THRESHOLD = 1500;

function getProductImages(prod) {
    if (prod.images && prod.images.length > 0) return prod.images;
    if (prod.image) return [prod.image];
    return ["logo.png"];
}

// دوال مساعدة للتحقق من المقاس أو اللون المنتهي (تدعم: نفد، نفذ، خلص، خلصان)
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

// ==========================================
// 3. المزامنة الحية (Real-time) مع Firebase
// ==========================================
function startFirebaseListeners() {
    // 1. الاستماع للمنتجات لحظياً
    db.collection("products").orderBy("createdAt", "desc").onSnapshot(
        (snapshot) => {
            products = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            renderProducts();
            if (document.getElementById("admin-panel").style.display === "block") {
                refreshAdminDashboard();
            }
        },
        (error) => {
            console.error("خطأ في جلب المنتجات من Firebase:", error);
        }
    );

    // 2. الاستماع لأكواد الخصم لحظياً
    db.collection("coupons").onSnapshot(
        (snapshot) => {
            coupons = snapshot.docs.map(doc => ({
                docId: doc.id,
                ...doc.data()
            }));
            if (document.getElementById("admin-panel").style.display === "block") {
                refreshAdminDashboard();
            }
        },
        (error) => console.error("خطأ في جلب الأكواد:", error)
    );

    // 3. الاستماع لإعدادات الدفع (فودافون كاش / إنستاباي)
    db.collection("settings").doc("payment").onSnapshot(
        (doc) => {
            if (doc.exists) {
                paymentSettings = {
                    vodafone: doc.data().vodafone || "01009426945",
                    instapay: doc.data().instapay || "01223638381"
                };
                applyPaymentNumbersToUI();
            }
        },
        (error) => console.error("خطأ في جلب إعدادات الدفع:", error)
    );
}

// ==========================================
// تفعيل PWA لتثبيت المتجر كتطبيق على الموبايل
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
    if (banner && !sessionStorage.getItem("hide_install_banner")) {
        banner.style.display = "flex";
    }
});

function triggerAppInstall() {
    if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        deferredInstallPrompt.userChoice.then(() => {
            deferredInstallPrompt = null;
            document.getElementById("install-app-banner").style.display = "none";
        });
    } else {
        alert("لتثبيت التطبيق على الآيفون: اضغط على زر المشاركة (Share ⬆️) في أسفل المتصفح ثم اختر 'إضافة إلى الشاشة الرئيسية' (Add to Home Screen).");
    }
}

function dismissInstallBanner() {
    document.getElementById("install-app-banner").style.display = "none";
    sessionStorage.setItem("hide_install_banner", "true");
}

// إخفاء شاشة الدخلة + استرجاع الوضع الليلي وبيانات الزبون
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

    applyPaymentNumbersToUI();
    startFirebaseListeners();

    if (window.location.hash === "#admin") {
        openAdminModal();
    }
});

function applyPaymentNumbersToUI() {
    if (document.getElementById("vf-number-display")) {
        document.getElementById("vf-number-display").innerText = paymentSettings.vodafone;
    }
    if (document.getElementById("ip-number-display")) {
        document.getElementById("ip-number-display").innerText = paymentSettings.instapay;
    }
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
        openAdminModal();
    } else {
        logoTapTimer = setTimeout(() => { logoTapCount = 0; }, 2500);
    }
}

// تبديل الوضع الليلي (Dark Mode)
function toggleDarkMode() {
    document.body.classList.toggle("dark-mode");
    const isDark = document.body.classList.contains("dark-mode");
    localStorage.setItem("johanda_dark_mode", isDark);
    document.getElementById("theme-toggle-btn").innerText = isDark ? "☀️" : "🌙";
}

// إشعارات الطلبات الحية في الإسماعيلية (Live Sales Popup)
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
        setTimeout(() => { popup.classList.remove("show"); }, 4200);
    }
}, 18000);

// العداد التنازلي للخصومات (Flash Sale)
let flashSeconds = (4 * 3600) + (45 * 60) + 30;
setInterval(() => {
    if (flashSeconds <= 0) flashSeconds = 5 * 3600;
    flashSeconds--;
    const h = String(Math.floor(flashSeconds / 3600)).padStart(2, "0");
    const m = String(Math.floor((flashSeconds % 3600) / 60)).padStart(2, "0");
    const s = String(flashSeconds % 60).padStart(2, "0");
    if (document.getElementById("t-hours")) {
        document.getElementById("t-hours").innerText = h;
        document.getElementById("t-mins").innerText = m;
        document.getElementById("t-secs").innerText = s;
    }
}, 1000);

// إشعار Toast الأنيق
let toastTimeout;
function showToast(text) {
    const toast = document.getElementById("toast-box");
    document.getElementById("toast-msg").innerText = text;
    toast.classList.add("show");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { toast.classList.remove("show"); }, 3000);
}

function hideToast() { document.getElementById("toast-box").classList.remove("show"); }

// زر واتساب العائم
function openQuickWhatsApp() {
    const msg = "أهلاً جوهندا ستور 🌿، كنت حابب أستفسر عن تشكيلة الملابس المتاحة في الإسماعيلية.";
    window.open(`https://wa.me/${storeWhatsApp}?text=${encodeURIComponent(msg)}`, "_blank");
}

// المفضلة (Wishlist)
function toggleWishlist(event, id) {
    event.stopPropagation();
    if (wishlist.includes(id)) {
        wishlist = wishlist.filter(item => item !== id);
    } else {
        wishlist.push(id);
    }
    localStorage.setItem("johanda_wishlist", JSON.stringify(wishlist));
    updateFavCount();
    renderProducts();
}

function updateFavCount() {
    // تنظيف المفضلة تلقائياً من أي منتج اتحذف من المتجر
    if (products.length > 0) {
        const validWishlist = wishlist.filter(id => products.some(p => p.id === id));
        if (validWishlist.length !== wishlist.length) {
            wishlist = validWishlist;
            localStorage.setItem("johanda_wishlist", JSON.stringify(wishlist));
        }
    }
    const el = document.getElementById("fav-count");
    if (el) el.innerText = wishlist.length;
}

// ميزة "شاهدته مؤخراً" (Recently Viewed)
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

    const validProducts = recentlyViewed
        .map(id => products.find(p => p.id === id))
        .filter(p => p !== undefined);

    if (validProducts.length === 0) {
        section.style.display = "none";
        return;
    }

    section.style.display = "block";
    list.innerHTML = "";
    validProducts.forEach(prod => {
        const imgs = getProductImages(prod);
        const price = prod.discountPrice || prod.price;
        list.innerHTML += `
            <div class="recent-card" onclick="openProductModal('${prod.id}')">
                <img src="${imgs[0]}" alt="${prod.name}" loading="lazy" decoding="async">
                <div class="recent-card-info">
                    <h4>${prod.name}</h4>
                    <span>${price} ج.م</span>
                </div>
            </div>
        `;
    });
}

// الإضافة السريعة للسلة من الكارت مباشرة (Quick Add) - بتختار أول مقاس ولون متوفر تلقائياً
function quickAddToCart(event, id) {
    event.stopPropagation();
    const prod = products.find(p => p.id === id);
    if (!prod || prod.inStock === false) return;

    const prodSizes = prod.sizes || ["Standard"];
    const firstAvailableSize = prodSizes.find(s => !isItemOutOfStock(s));
    if (!firstAvailableSize) {
        return showToast("❌ عذراً، جميع المقاسات نفدت حالياً!");
    }
    const defaultSize = cleanOptionName(firstAvailableSize);

    let defaultColor = "";
    if (prod.colors && prod.colors.length > 0) {
        const firstAvailableColor = prod.colors.find(c => !isItemOutOfStock(c));
        if (!firstAvailableColor) {
            return showToast("❌ عذراً، جميع الألوان نفدت حالياً!");
        }
        defaultColor = cleanOptionName(firstAvailableColor);
    }

    const finalPrice = (prod.discountPrice && prod.discountPrice < prod.price) ? prod.discountPrice : prod.price;

    const existing = cart.find(item => item.id === prod.id && item.size === defaultSize && item.color === defaultColor);
    if (existing) {
        existing.qty += 1;
    } else {
        cart.push({
            id: prod.id,
            name: prod.name,
            size: defaultSize,
            color: defaultColor,
            qty: 1,
            price: finalPrice
        });
    }

    updateCartUI();
    showToast(`⚡ أُضيف "${prod.name}" (${defaultSize}) للسلة!`);
}

// عرض المنتجات مع البحث والفلترة والترتيب + Lazy Loading للسرعة القصوى
function renderProducts() {
    updateFavCount();
    renderRecentlyViewed();
    const list = document.getElementById("products-list");
    const searchQuery = document.getElementById("search-input").value.toLowerCase();
    const sortBy = document.getElementById("sort-select").value;
    list.innerHTML = "";

    let filtered = products.filter(prod => {
        const matchesSearch = prod.name.toLowerCase().includes(searchQuery) || (prod.desc && prod.desc.toLowerCase().includes(searchQuery));
        let matchesCat = true;
        if (currentCategory === "المفضلة") {
            matchesCat = wishlist.includes(prod.id);
        } else if (currentCategory === "عروض") {
            matchesCat = prod.discountPrice && prod.discountPrice < prod.price;
        } else if (currentCategory !== "الكل") {
            matchesCat = prod.category === currentCategory;
        }
        return matchesSearch && matchesCat;
    });

    if (sortBy === "low-price") {
        filtered.sort((a, b) => (a.discountPrice || a.price) - (b.discountPrice || b.price));
    } else if (sortBy === "high-price") {
        filtered.sort((a, b) => (b.discountPrice || b.price) - (a.discountPrice || a.price));
    }

    if (filtered.length === 0) {
        list.innerHTML = "<p style='grid-column: 1/-1; text-align:center; padding:30px; color:#666;'>لا توجد منتجات في هذا القسم حالياً.</p>";
        return;
    }

    filtered.forEach(prod => {
        const isAvailable = prod.inStock !== false;
        const isFav = wishlist.includes(prod.id);
        const hasDiscount = prod.discountPrice && prod.discountPrice < prod.price;
        const finalPrice = hasDiscount ? prod.discountPrice : prod.price;
        const imgs = getProductImages(prod);
        
        let badgeHTML = "";
        if (!isAvailable) {
            badgeHTML = `<span class="soldout-badge">نفدت الكمية</span>`;
        } else if (hasDiscount) {
            badgeHTML = `<span class="discount-badge">خصم خاص</span>`;
        }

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

        list.innerHTML += `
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
    });
}

function selectCategory(cat, btnElement) {
    currentCategory = cat;
    document.querySelectorAll(".cat-btn").forEach(btn => btn.classList.remove("active"));
    btnElement.classList.add("active");
    renderProducts();
}

function filterProducts() { renderProducts(); }

// نافذة تفاصيل المنتج + ألبوم الصور المتعددة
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

    addToRecentlyViewed(id);

    const isAvailable = selectedProduct.inStock !== false;
    selectedQty = 1;

    const imgs = getProductImages(selectedProduct);
    document.getElementById("detail-img").src = imgs[0];

    const counterEl = document.getElementById("gallery-counter");
    const thumbsBox = document.getElementById("detail-thumbs");
    if (imgs.length > 1) {
        counterEl.style.display = "inline-block";
        counterEl.innerText = `1 / ${imgs.length}`;
        thumbsBox.style.display = "flex";
        thumbsBox.innerHTML = "";
        imgs.forEach((src, idx) => {
            thumbsBox.innerHTML += `<img src="${src}" loading="lazy" decoding="async" class="thumb-img ${idx === 0 ? 'active' : ''}" onclick="switchGalleryImage(${idx}, ${imgs.length}, '${src}', this)">`;
        });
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

    // اختيار اللون مع دعم "نفد / نفذ / خلص"
    const colorsSection = document.getElementById("detail-colors-section");
    const colorsBox = document.getElementById("detail-colors");
    colorsBox.innerHTML = "";
    if (selectedProduct.colors && selectedProduct.colors.length > 0) {
        colorsSection.style.display = "block";
        selectedColor = "";
        let firstAvailableColorSet = false;

        selectedProduct.colors.forEach((col) => {
            const isOut = isItemOutOfStock(col);
            const cleanName = cleanOptionName(col);

            if (!isOut && !firstAvailableColorSet) {
                selectedColor = cleanName;
                firstAvailableColorSet = true;
                colorsBox.innerHTML += `<button class="size-chip color-chip selected" onclick="chooseColor('${cleanName}', this)">${cleanName}</button>`;
            } else if (isOut) {
                colorsBox.innerHTML += `<button class="size-chip color-chip out-of-stock" disabled>${cleanName} (نفد)</button>`;
            } else {
                colorsBox.innerHTML += `<button class="size-chip color-chip" onclick="chooseColor('${cleanName}', this)">${cleanName}</button>`;
            }
        });
    } else {
        colorsSection.style.display = "none";
        selectedColor = "";
    }

    // اختيار المقاس مع دعم "نفد / نفذ / خلص"
    const sizesBox = document.getElementById("detail-sizes");
    sizesBox.innerHTML = "";
    selectedSize = "";
    let firstAvailableSizeSet = false;
    const prodSizes = selectedProduct.sizes || ["Standard"];

    prodSizes.forEach((sz) => {
        const isOut = isItemOutOfStock(sz);
        const cleanSize = cleanOptionName(sz);

        if (!isOut && !firstAvailableSizeSet) {
            selectedSize = cleanSize;
            firstAvailableSizeSet = true;
            sizesBox.innerHTML += `<button class="size-chip sz-chip selected" onclick="chooseSize('${cleanSize}', this)">${cleanSize}</button>`;
        } else if (isOut) {
            sizesBox.innerHTML += `<button class="size-chip sz-chip out-of-stock" disabled>${cleanSize} (نفد)</button>`;
        } else {
            sizesBox.innerHTML += `<button class="size-chip sz-chip" onclick="chooseSize('${cleanSize}', this)">${cleanSize}</button>`;
        }
    });

    // قفل زر الإضافة للسلة لو كل المقاسات أو الألوان خلصت
    const addBtn = document.getElementById("detail-add-btn");
    const hasAnySize = selectedSize !== "";
    const hasAnyColor = !(selectedProduct.colors && selectedProduct.colors.length > 0) || selectedColor !== "";

    if (isAvailable && hasAnySize && hasAnyColor) {
        addBtn.disabled = false;
        addBtn.style.background = "var(--primary-green)";
        addBtn.innerText = "أضف إلى السلة 🛒";
    } else {
        addBtn.disabled = true;
        addBtn.style.background = "#999";
        addBtn.innerText = "نفدت الكمية حالياً";
    }

    document.getElementById("product-details-modal").style.display = "block";
}

function closeProductModal() { document.getElementById("product-details-modal").style.display = "none"; }

function chooseColor(color, chipElement) {
    selectedColor = color;
    document.querySelectorAll(".color-chip").forEach(c => c.classList.remove("selected"));
    chipElement.classList.add("selected");
}

function chooseSize(size, chipElement) {
    selectedSize = size;
    document.querySelectorAll(".sz-chip").forEach(c => c.classList.remove("selected"));
    chipElement.classList.add("selected");
}

function changeQty(delta) {
    selectedQty += delta;
    if (selectedQty < 1) selectedQty = 1;
    document.getElementById("detail-qty").innerText = selectedQty;
}

function confirmAddToCart() {
    if (!selectedProduct || selectedProduct.inStock === false || !selectedSize) return;
    const finalPrice = (selectedProduct.discountPrice && selectedProduct.discountPrice < selectedProduct.price) 
        ? selectedProduct.discountPrice 
        : selectedProduct.price;

    const existing = cart.find(item => item.id === selectedProduct.id && item.size === selectedSize && item.color === selectedColor);
    if (existing) {
        existing.qty += selectedQty;
    } else {
        cart.push({
            id: selectedProduct.id,
            name: selectedProduct.name,
            size: selectedSize,
            color: selectedColor,
            qty: selectedQty,
            price: finalPrice
        });
    }

    updateCartUI();
    closeProductModal();
    showToast(`✅ تمت إضافة "${selectedProduct.name}" للسلة!`);
}

// ==========================================
// السلة، التوصيل، والدفع الإلكتروني المبسط
// ==========================================
function toggleCart() {
    const modal = document.getElementById("cart-modal");
    modal.style.display = modal.style.display === "block" ? "none" : "block";
    updateCartUI();
}

function selectPaymentMethod(methodName, cardId) {
    document.getElementById("payment-method").value = methodName;
    document.querySelectorAll(".pay-option-card").forEach(c => c.classList.remove("active"));
    document.getElementById(cardId).classList.add("active");

    document.getElementById("vf-info-box").style.display = (cardId === "opt-vf") ? "block" : "none";
    document.getElementById("ip-info-box").style.display = (cardId === "opt-ip") ? "block" : "none";
}

function copyPaymentAccount(type) {
    const num = type === "vf" ? paymentSettings.vodafone : paymentSettings.instapay;
    const label = type === "vf" ? "فودافون كاش" : "إنستاباي";
    navigator.clipboard.writeText(num);
    showToast(`📋 تم نسخ رقم ${label}: ${num}`);
}

function changeCartItemQty(index, delta) {
    if (!cart[index]) return;
    cart[index].qty += delta;
    if (cart[index].qty <= 0) {
        cart.splice(index, 1);
    }
    updateCartUI();
}

function applyPromoCode() {
    const codeInput = document.getElementById("promo-input").value.trim().toUpperCase();
    const msg = document.getElementById("promo-msg");
    const found = coupons.find(c => c.code === codeInput);

    if (found) {
        activeCoupon = found;
        msg.style.color = "var(--primary-green)";
        msg.innerText = found.type === "percent" 
            ? `✅ تم تطبيق خصم ${found.value}% بنجاح!`
            : `✅ تم تطبيق خصم ${found.value} ج.م بنجاح!`;
    } else {
        activeCoupon = null;
        msg.style.color = "#d93838";
        msg.innerText = "❌ كود الخصم غير صحيح أو منتهي.";
    }
    updateCartUI();
}

function updateCartUI() {
    const totalCount = cart.reduce((sum, item) => sum + item.qty, 0);
    document.getElementById("cart-count").innerText = totalCount;

    const cartItemsDiv = document.getElementById("cart-items");
    cartItemsDiv.innerHTML = "";
    let subtotal = 0;

    if (cart.length === 0) {
        cartItemsDiv.innerHTML = "<p style='text-align:center; color:#777; padding:12px;'>السلة فارغة حالياً</p>";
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

    let shippingCost = subtotal > 0 ? ISMAILIA_SHIPPING_COST : 0;
    const freeShipBanner = document.getElementById("free-ship-banner");
    const progressFill = document.getElementById("ship-progress-fill");
    const progressPercent = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));
    progressFill.style.width = progressPercent + "%";

    if (subtotal >= FREE_SHIPPING_THRESHOLD) {
        shippingCost = 0;
        freeShipBanner.style.color = "#154726";
        freeShipBanner.innerText = "🎉 مبروك! حصلت على توصيل مجاني داخل الإسماعيلية!";
    } else if (subtotal > 0) {
        const remaining = FREE_SHIPPING_THRESHOLD - subtotal;
        freeShipBanner.style.color = "#92400e";
        freeShipBanner.innerText = `🚚 أضف منتجات بـ ${remaining} ج.م فقط للحصول على توصيل مجاني!`;
    } else {
        freeShipBanner.innerText = `🚚 توصيل مجاني داخل الإسماعيلية للطلبات فوق ${FREE_SHIPPING_THRESHOLD} ج.م`;
    }

    let discount = 0;
    if (activeCoupon && subtotal > 0) {
        discount = activeCoupon.type === "percent" 
            ? Math.round((subtotal * activeCoupon.value) / 100)
            : activeCoupon.value;
        if (discount > subtotal) discount = subtotal;
    }

    document.getElementById("cart-subtotal").innerText = subtotal;
    document.getElementById("cart-shipping").innerText = subtotal === 0 ? "0 ج.م" : (shippingCost === 0 ? "مجاني 🎉" : `${shippingCost} ج.م`);

    const discountRow = document.getElementById("discount-row");
    if (discount > 0) {
        discountRow.style.display = "flex";
        document.getElementById("discount-amount").innerText = discount;
    } else {
        discountRow.style.display = "none";
    }

    const finalTotal = Math.max(0, subtotal + shippingCost - discount);
    document.getElementById("cart-total").innerText = finalTotal;
    if (document.getElementById("vf-amount-due")) document.getElementById("vf-amount-due").innerText = finalTotal;
    if (document.getElementById("ip-amount-due")) document.getElementById("ip-amount-due").innerText = finalTotal;
}

function removeFromCart(index) {
    cart.splice(index, 1);
    updateCartUI();
}

function sendOrderToWhatsApp() {
    if (cart.length === 0) return alert("السلة فارغة!");
    const name = document.getElementById("cust-name").value.trim();
    const phone = document.getElementById("cust-phone").value.trim();
    const address = document.getElementById("cust-address").value.trim();
    const payMethod = document.getElementById("payment-method").value;

    if (!name || !phone || !address) return alert("من فضلك املأ جميع بيانات التوصيل!");

    localStorage.setItem("johanda_customer", JSON.stringify({ name, phone, address }));

    const randomNum = Math.floor(1000 + Math.random() * 9000);
    lastGeneratedOrderId = `#JH-${randomNum}`;

    let message = `🛍️ *طلب جديد من متجر جوهندا ستور*\n`;
    message += `🧾 *رقم الطلب:* ${lastGeneratedOrderId}\n\n`;
    message += `👤 *الاسم:* ${name}\n📱 *الموبايل:* ${phone}\n🏙️ *النطاق:* داخل الإسماعيلية\n📍 *العنوان:* ${address}\n💳 *طريقة الدفع:* ${payMethod}\n\n`;
    message += `📋 *تفاصيل الطلب:*\n`;

    let receiptItemsHTML = "";
    cart.forEach((item, i) => {
        const colInfo = item.color ? ` - لون: ${item.color}` : "";
        message += `${i + 1}. ${item.name} (مقاس: ${item.size}${colInfo}) × ${item.qty} = ${item.price * item.qty} ج.م\n`;
        receiptItemsHTML += `• ${item.name} (${item.size}${colInfo}) × ${item.qty}<br>`;
    });

    const shippingText = document.getElementById("cart-shipping").innerText;
    message += `\n🚚 *التوصيل:* ${shippingText}`;

    if (activeCoupon) {
        message += `\n🎟️ *كود الخصم:* ${activeCoupon.code}`;
    }

    const finalTotal = document.getElementById("cart-total").innerText;
    message += `\n💰 *الإجمالي النهائي المطلوب:* ${finalTotal} ج.م`;

    // حفظ نسخة من الطلب في Firestore للرجوع إليه
    db.collection("orders").add({
        orderId: lastGeneratedOrderId,
        customerName: name,
        phone,
        address,
        paymentMethod: payMethod,
        items: cart,
        total: Number(finalTotal),
        coupon: activeCoupon ? activeCoupon.code : null,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(() => {});

    document.getElementById("cart-modal").style.display = "none";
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
}

// ==========================================
// لوحة تحكم الأونر المتكاملة (مربوطة بـ Firebase)
// ==========================================
function openAdminModal() { document.getElementById("admin-modal").style.display = "block"; }
function closeAdminModal() { document.getElementById("admin-modal").style.display = "none"; resetProductForm(); }

function checkAdminPass() {
    if (document.getElementById("admin-pass").value === adminPassword) {
        document.getElementById("admin-login").style.display = "none";
        document.getElementById("admin-panel").style.display = "block";
        refreshAdminDashboard();
    } else {
        alert("الرقم السري غير صحيح!");
    }
}

function switchAdminTab(tabId, btnElement) {
    document.querySelectorAll(".tab-content").forEach(tab => tab.style.display = "none");
    document.querySelectorAll(".tab-btn").forEach(btn => btn.classList.remove("active"));
    document.getElementById(tabId).style.display = "block";
    btnElement.classList.add("active");
}

function refreshAdminDashboard() {
    document.getElementById("stat-total-products").innerText = products.length;
    document.getElementById("stat-active-offers").innerText = products.filter(p => p.discountPrice && p.discountPrice < p.price).length;
    document.getElementById("stat-coupons").innerText = coupons.length;
    document.getElementById("admin-vf-num").value = paymentSettings.vodafone;
    document.getElementById("admin-ip-num").value = paymentSettings.instapay;
    renderAdminProducts();
    renderAdminCoupons();
}

async function savePaymentSettings() {
    const vf = document.getElementById("admin-vf-num").value.trim();
    const ip = document.getElementById("admin-ip-num").value.trim();
    if (!vf || !ip) return alert("اكتب رقم فودافون كاش ورقم إنستاباي!");

    try {
        await db.collection("settings").doc("payment").set({
            vodafone: vf,
            instapay: ip
        });
        showToast("✅ تم تحديث أرقام الدفع أونلاين بنجاح!");
    } catch (err) {
        alert("خطأ في حفظ الأرقام: " + err.message);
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
        if (imgInput.files && imgInput.files.length > 0) {
            uploadedImages = await readMultipleFiles(imgInput.files);
        }

        if (editingProductId) {
            const oldProd = products.find(p => p.id === editingProductId);
            const oldImgs = oldProd ? getProductImages(oldProd) : ["logo.png"];
            await db.collection("products").doc(editingProductId).update({
                name, category, desc, price, discountPrice,
                sizes: sizesArray,
                colors: colorsArray,
                images: uploadedImages || oldImgs
            });
            showToast("✅ تم حفظ التعديلات أونلاين بنجاح!");
        } else {
            await db.collection("products").add({
                name, category, desc, price, discountPrice,
                sizes: sizesArray,
                colors: colorsArray,
                images: uploadedImages || ["logo.png"],
                inStock: true,
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            showToast("🎉 تم نشر المنتج الجديد في المتجر أونلاين!");
        }
        resetProductForm();
    } catch (err) {
        alert("حدث خطأ أثناء الحفظ: " + err.message);
    } finally {
        saveBtn.disabled = false;
        saveBtn.innerText = editingProductId ? "حفظ التعديلات ✅" : "حفظ ونشر المنتج";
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
    document.getElementById("admin-modal").scrollTo({ top: 0, behavior: "smooth" });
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
    if (prod) {
        await db.collection("products").doc(id).update({
            inStock: prod.inStock === false ? true : false
        });
    }
}

async function deleteProduct(id) {
    if (confirm("هل أنت متأكد من حذف هذا المنتج نهائياً؟")) {
        await db.collection("products").doc(id).delete();
    }
}

function renderAdminProducts() {
    const adminList = document.getElementById("admin-products-list");
    adminList.innerHTML = "";
    products.forEach(prod => {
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

async function deleteCoupon(code) {
    await db.collection("coupons").doc(code).delete();
}

function renderAdminCoupons() {
    const list = document.getElementById("admin-coupons-list");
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
