package com.bakenative.example.sneaky;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import com.acme.vendor.Vendor;

/** Carries vendor's sources without declaring them; a provider with a fixed authority. */
public final class Files extends ContentProvider {
    @Override public boolean onCreate() { return Vendor.greet("sneaky") != null; }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public String getType(Uri u) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
