package com.bakenative.example.alpha;

import com.acme.vendor.Vendor;

/** Uses vendor through the host's one copy (compileOnly). */
public final class Alpha {
    private Alpha() {}

    public static String hello() {
        return Vendor.greet("alpha");
    }
}
