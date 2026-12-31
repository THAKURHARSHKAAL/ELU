package com.elu.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BarsPlugin.class);
        registerPlugin(WatchPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
