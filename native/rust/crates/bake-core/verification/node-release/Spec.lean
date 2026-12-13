module
prelude
public import Trusted.MirSemantics

@[expose] public section
namespace Spec
open Trusted.MirAst Trusted.MirSemantics

def eligible : Bool → Bool → Bool → Bool
  | false, false, false => true
  | _, _, _ => false

def call (root attached refs : Bool) : Query :=
  { args := [.bool root, .bool attached, .bool refs] }

def result (root attached refs : Bool) : TerminalOut :=
  .returned ⟨.bool (eligible root attached refs), ⟨[]⟩⟩

noncomputable def guardCorrect (p : Program) : Prop :=
  ∀ root attached refs : Bool,
    let entry := entryProgForBody p 0
    let q := call root attached refs
    let out := result root attached refs
    SatisfiesPost entry q (fun actual => actual = out) ∧
      (¬ Diverges entry q) ∧ Behavior entry q out

-- One attached non-root node, one JS handle, and one release by each owner.
structure Lifetime where
  attached : Bool := true
  js : Bool := true
  queued : Bool := false
  frees : Nat := 0

def finalize (s : Lifetime) : Lifetime :=
  { s with js := false, queued := !s.attached }

def detach (s : Lifetime) : Lifetime :=
  { s with attached := false, frees := if s.js then s.frees else s.frees + 1 }

def drain (s : Lifetime) : Lifetime :=
  if s.queued && eligible false s.attached s.js then
    { s with queued := false, frees := s.frees + 1 }
  else s

def releaseOrders : Prop :=
  ∀ gcFirst : Bool,
    let first := if gcFirst then finalize {} else detach {}
    let second := if gcFirst then detach (drain first) else finalize (drain first)
    first.frees = 0 ∧ (drain first).frees = 0 ∧
      second.queued = !gcFirst ∧ second.frees = (if gcFirst then 1 else 0) ∧
      (drain second).frees = 1 ∧ (drain second).queued = false ∧
      (drain (drain second)).frees = 1

noncomputable def specs : Specs :=
  ⟨fun _ _ => True, fun p => guardCorrect p ∧ releaseOrders⟩

end Spec
end
