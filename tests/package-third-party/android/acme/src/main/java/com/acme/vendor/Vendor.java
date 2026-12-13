package com.acme.vendor;

/** Stands in for a third-party library (version 1.4.0). */
public final class Vendor {
    public static final String VERSION = "1.4.0";

    private Vendor() {}

    public static String greet(String name) {
        return "vendor " + VERSION + ": " + name;
    }
}
