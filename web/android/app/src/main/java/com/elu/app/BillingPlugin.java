package com.elu.app;

import androidx.annotation.NonNull;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClient.BillingResponseCode;
import com.android.billingclient.api.BillingClient.ProductType;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONException;

/** Google Play's payment window. It adds no coins itself: the server checks each purchase with Google and then uses it up. */
@CapacitorPlugin(name = "EluBilling")
public class BillingPlugin extends Plugin {
    private static final String QUIET = "Google Play isn’t answering right now. Try again a little later.";
    private BillingClient client;
    private final Map<String, ProductDetails> known = new HashMap<>();
    private PluginCall buying;

    @Override
    public void load() {
        client = BillingClient.newBuilder(getContext())
            .setListener(this::onPurchases)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    private void ready(PluginCall call, Runnable then) {
        if (client.isReady()) { then.run(); return; }
        client.startConnection(new BillingClientStateListener() {
            private boolean answered;

            @Override
            public void onBillingSetupFinished(@NonNull BillingResult result) {
                if (answered) return;
                answered = true;
                if (result.getResponseCode() == BillingResponseCode.OK) then.run(); else call.reject(QUIET);
            }

            @Override
            public void onBillingServiceDisconnected() {}
        });
    }

    @PluginMethod
    public void products(PluginCall call) {
        List<QueryProductDetailsParams.Product> list = new ArrayList<>();
        try {
            for (Object id : call.getArray("ids").toList()) list.add(QueryProductDetailsParams.Product.newBuilder().setProductId(String.valueOf(id)).setProductType(ProductType.INAPP).build());
        } catch (JSONException e) { call.reject(QUIET); return; }
        ready(call, () -> client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(list).build(), (result, found) -> {
            if (result.getResponseCode() != BillingResponseCode.OK) { call.reject(QUIET); return; }
            JSArray out = new JSArray();
            for (ProductDetails p : found.getProductDetailsList()) {
                if (p.getOneTimePurchaseOfferDetails() == null) continue;
                synchronized (known) { known.put(p.getProductId(), p); }
                out.put(new JSObject().put("id", p.getProductId()).put("price", p.getOneTimePurchaseOfferDetails().getFormattedPrice()));
            }
            call.resolve(new JSObject().put("products", out));
        }));
    }

    @PluginMethod
    public void buy(PluginCall call) {
        ProductDetails product;
        synchronized (known) { product = known.get(call.getString("id", "")); }
        String account = call.getString("account", "");
        if (product == null || account.isEmpty()) { call.reject(QUIET); return; }
        ready(call, () -> getActivity().runOnUiThread(() -> {
            if (buying != null) buying.resolve(new JSObject().put("cancelled", true));
            buying = call;
            List<BillingFlowParams.ProductDetailsParams> items = new ArrayList<>();
            items.add(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product).build());
            BillingResult result = client.launchBillingFlow(getActivity(), BillingFlowParams.newBuilder().setProductDetailsParamsList(items).setObfuscatedAccountId(account).build());
            if (result.getResponseCode() != BillingResponseCode.OK) onPurchases(result, null);
        }));
    }

    /** The payment window closed, or a payment made earlier went through just now. */
    private void onPurchases(BillingResult result, List<Purchase> list) {
        getActivity().runOnUiThread(() -> {
            PluginCall call = buying;
            buying = null;
            int code = result.getResponseCode();
            if (code == BillingResponseCode.OK && list != null && !list.isEmpty()) {
                for (Purchase p : list) {
                    if (call != null && p.getProducts().contains(call.getString("id"))) {
                        call.resolve(describe(p));
                        call = null;
                    } else if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) notifyListeners("purchased", new JSObject());
                }
                if (call != null) call.resolve(new JSObject().put("pending", true));
            } else if (call == null) return;
            else if (code == BillingResponseCode.USER_CANCELED) call.resolve(new JSObject().put("cancelled", true));
            else if (code == BillingResponseCode.ITEM_ALREADY_OWNED) call.resolve(new JSObject().put("owned", true));
            else call.reject(QUIET);
        });
    }

    private static JSObject describe(Purchase p) {
        return new JSObject().put("id", p.getProducts().get(0)).put("token", p.getPurchaseToken()).put("pending", p.getPurchaseState() != Purchase.PurchaseState.PURCHASED);
    }

    /** Everything that is paid but not used up yet. */
    @PluginMethod
    public void owned(PluginCall call) {
        ready(call, () -> client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(ProductType.INAPP).build(), (result, list) -> {
            JSArray out = new JSArray();
            if (result.getResponseCode() == BillingResponseCode.OK) for (Purchase p : list) if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) out.put(describe(p));
            call.resolve(new JSObject().put("purchases", out));
        }));
    }

    @Override
    protected void handleOnDestroy() { client.endConnection(); }
}
