package com.bakenative.example.delta;

import com.acme.vendor.Vendor;

/** Declares vendor "isolated" but compiles it in under its original package. */
public final class Delta {
    private Delta() {}

    public static String hello() {
        return Vendor.greet("delta");
    }
}
