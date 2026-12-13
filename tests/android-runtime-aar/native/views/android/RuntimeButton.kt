package com.bakenative.aarapp

import android.content.Context
import android.widget.Button
import com.bakenative.views.generated.RuntimeButtonViewSpec

class RuntimeButton : RuntimeButtonViewSpec<Button>() {
    override fun makeView(context: Context): Button = Button(context).apply {
        isAllCaps = false
        setOnClickListener { emitButtonAction(this, ButtonAction(text.toString())) }
    }

    override fun setLabel(view: Button, value: String?) {
        view.text = value.orEmpty()
    }
}
