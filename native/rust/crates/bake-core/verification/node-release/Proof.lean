module
prelude
public import Expected
import Anneal.MirWp

namespace Proof
open Trusted.MirAst Trusted.MirSemantics Anneal.MirWp

private theorem guard : Spec.guardCorrect Captured.program := by
  intro root attached refs
  let entry := entryProgForBody Captured.program 0
  let q := Spec.call root attached refs
  let out := Spec.result root attached refs
  have runs : execProg entry 32 q (fun actual => actual = out) := by
    cases root <;> cases attached <;> cases refs <;> rfl
  have ⟨post, terminates, _, returned, eq⟩ :=
    wellFormed_and_spec_of_wp entry q 32 _ (wpProg_of_execProg runs)
  rw [eq] at returned
  exact ⟨post, terminates, returned⟩

public theorem verify : Expected.claim := by
  refine ⟨rfl, rfl, rfl, rfl, rfl, rfl, ?_, guard, ?_⟩
  · intro id body found
    cases id with
    | succ _ => cases found
    | zero =>
      have same : Captured.program.bodies[0] = body := Option.some.inj found
      subst body
      refine ⟨found, rfl, ?_⟩
      intro args valid _
      have h : checkArgsMatch args [.bool, .bool, .bool] = true := valid
      let ⟨v, tail, e, hv, ht⟩ := checkArgsMatch_cons_iff.mp h
      let ⟨w, rest, f, hw, hr⟩ := checkArgsMatch_cons_iff.mp ht
      let ⟨x, last, g, hx, hl⟩ := checkArgsMatch_cons_iff.mp hr
      let ⟨r, er⟩ := checkVal_bool_iff.mp hv
      let ⟨a, ea⟩ := checkVal_bool_iff.mp hw
      let ⟨n, en⟩ := checkVal_bool_iff.mp hx
      rw [e, f, g, checkArgsMatch_nil_iff.mp hl, er, ea, en]
      exact (guard r a n).1.1
  · intro gcFirst
    cases gcFirst <;> decide

end Proof
