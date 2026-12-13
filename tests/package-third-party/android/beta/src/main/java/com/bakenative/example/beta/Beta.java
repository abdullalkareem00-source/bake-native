package com.bakenative.example.beta;

import com.bakenative.example.beta.isolated.com.acme.vendor.Vendor;

/** Uses its own relocated copy of vendor and loads libbeta.so (which needs libbeta_vendorc.so). */
public final class Beta {
    private Beta() {}

    public static String hello() {
        System.loadLibrary("beta");
        return Vendor.greet("beta");
    }
}
