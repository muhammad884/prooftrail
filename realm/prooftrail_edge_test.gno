package prooftrail

import (
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
)

const h3 = "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"
const hUp = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"

func TestEdgeReviewerRemoval(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	setup(cur)
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("bob")))
	id := SubmitContribution(cross(cur), 1, url, h1, "")
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	AddReviewer(cross(cur), 1, testutils.TestAddress("carol"))
	mustPanic(t, "add reviewer twice", func() { AddReviewer(cross(cur), 1, testutils.TestAddress("carol")) })
	RemoveReviewer(cross(cur), 1, testutils.TestAddress("carol"))
	mustPanic(t, "remove non-reviewer", func() { RemoveReviewer(cross(cur), 1, testutils.TestAddress("carol")) })
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("carol")))
	mustPanic(t, "removed reviewer accepts", func() { AcceptSubmission(cross(cur), id, "x") })
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("bob")))
	mustPanic(t, "non-admin removes reviewer", func() { RemoveReviewer(cross(cur), 1, testutils.TestAddress("alice")) })
}

func TestEdgeBadIDs(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	setup(cur)
	mustPanic(t, "accept id 0", func() { AcceptSubmission(cross(cur), 0, "") })
	mustPanic(t, "accept id 99", func() { AcceptSubmission(cross(cur), 99, "") })
	mustPanic(t, "accept id -1", func() { AcceptSubmission(cross(cur), -1, "") })
	mustPanic(t, "reject id 99", func() { RejectSubmission(cross(cur), 99, "reason") })
	mustPanic(t, "task in community 99", func() { CreateTask(cross(cur), 99, "Title ok", "", "") })
	mustPanic(t, "task in community 0", func() { CreateTask(cross(cur), 0, "Title ok", "", "") })
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("bob")))
	mustPanic(t, "submit to task 0", func() { SubmitContribution(cross(cur), 0, url, h1, "") })
	mustPanic(t, "submit to task -1", func() { SubmitContribution(cross(cur), -1, url, h1, "") })
}

func TestEdgeNonAdminTaskControls(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	setup(cur)
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("bob")))
	mustPanic(t, "non-admin UpdateTask", func() { UpdateTask(cross(cur), 1, "x", "y") })
	mustPanic(t, "non-admin CloseTask", func() { CloseTask(cross(cur), 1) })
	if tasks[0].status != TaskOpen {
		t.Fatal("task must still be open")
	}
}

func TestEdgeCrossCommunityIsolation(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	setup(cur)
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("dave")))
	CreateCommunity(cross(cur), "Other Guild", "second")
	CreateTask(cross(cur), 2, "Other task", "", "")
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("bob")))
	s1 := SubmitContribution(cross(cur), 1, url, h1, "")
	s2 := SubmitContribution(cross(cur), 2, url, h2, "")
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("dave")))
	mustPanic(t, "dave reviews community 1", func() { AcceptSubmission(cross(cur), s1, "x") })
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	mustPanic(t, "alice reviews community 2", func() { AcceptSubmission(cross(cur), s2, "x") })
	mustPanic(t, "alice creates task in community 2", func() { CreateTask(cross(cur), 2, "Nope nope", "", "") })
	AcceptSubmission(cross(cur), s1, "ok")
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("dave")))
	AcceptSubmission(cross(cur), s2, "ok")
	if submissions[s1-1].status != StatusAccepted || submissions[s2-1].status != StatusAccepted {
		t.Fatal("both should be accepted by their own reviewers")
	}
}

func TestEdgeRejectedEvidenceCanBeReused(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	setup(cur)
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("bob")))
	id := SubmitContribution(cross(cur), 1, url, h1, "")
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	RejectSubmission(cross(cur), id, "not enough")
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("carol")))
	id2 := SubmitContribution(cross(cur), 1, url, h1, "")
	if submissions[id2-1].status != StatusPending || submissions[id-1].status != StatusRejected {
		t.Fatal("old stays rejected, new is pending")
	}
}

func TestEdgeResubmitThenAcceptThenBlocked(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	setup(cur)
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("bob")))
	s1 := SubmitContribution(cross(cur), 1, url, h1, "")
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	RejectSubmission(cross(cur), s1, "redo")
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("bob")))
	s2 := SubmitContribution(cross(cur), 1, url, h2, "")
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	AcceptSubmission(cross(cur), s2, "")
	if submissions[s1-1].status != StatusRejected || submissions[s2-1].status != StatusAccepted {
		t.Fatal("history must keep rejected and accepted")
	}
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("bob")))
	mustPanic(t, "submit after accepted", func() { SubmitContribution(cross(cur), 1, url, h3, "") })
}

func TestEdgeInputValidation(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	setup(cur)
	mustPanic(t, "short community name", func() { CreateCommunity(cross(cur), "ab", "") })
	mustPanic(t, "control char in name", func() { CreateCommunity(cross(cur), "a\x01bcd", "") })
	mustPanic(t, "long title", func() { CreateTask(cross(cur), 1, strings.Repeat("t", 101), "", "") })
	mustPanic(t, "long description", func() { CreateTask(cross(cur), 1, "Title ok", strings.Repeat("d", 1001), "") })
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("bob")))
	mustPanic(t, "notes too long", func() { SubmitContribution(cross(cur), 1, url, h1, strings.Repeat("n", 501)) })
	mustPanic(t, "url with space", func() { SubmitContribution(cross(cur), 1, "https://a.example.com/a b", h1, "") })
	mustPanic(t, "url with quote", func() { SubmitContribution(cross(cur), 1, "https://a.example.com/a'b", h1, "") })
	mustPanic(t, "url not https", func() { SubmitContribution(cross(cur), 1, "ftp://a.example.com/file", h1, "") })
	mustPanic(t, "url too short", func() { SubmitContribution(cross(cur), 1, "https://a.b", h1, "") })
	mustPanic(t, "uppercase hash", func() { SubmitContribution(cross(cur), 1, url, hUp, "") })
	mustPanic(t, "short hash", func() { SubmitContribution(cross(cur), 1, url, h1[:63], "") })
	if len(submissions) != 0 {
		t.Fatal("no invalid submission may be stored")
	}
	SubmitContribution(cross(cur), 1, url, h1, strings.Repeat("n", 500)) // boundary is accepted
	if len(submissions) != 1 {
		t.Fatal("500-char notes should be accepted")
	}
}

func TestEdgePendingCanFinishAfterTaskClosed(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	setup(cur)
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("bob")))
	id := SubmitContribution(cross(cur), 1, url, h1, "")
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	CloseTask(cross(cur), 1)
	AcceptSubmission(cross(cur), id, "reviewed after close")
	if submissions[id-1].status != StatusAccepted {
		t.Fatal("pending submission may be decided after close (documented behavior)")
	}
}

func TestEdgeRenderEscaping(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	reset()
	CreateCommunity(cross(cur), "He said \"hi\" \\ ok", "line1\nline2")
	out := Render("api/communities")
	if !strings.Contains(out, "\\\"hi\\\"") || !strings.Contains(out, "\\\\") || !strings.Contains(out, "\\n") {
		t.Fatal("JSON output must escape quotes, backslashes and newlines: " + out)
	}
	if Render("api/tasks/99") != "[]" {
		t.Fatal("unknown community filter must return empty list")
	}
	if !strings.Contains(Render("api/nope"), "unknown path") {
		t.Fatal("unknown api path must return an error object")
	}
}

func TestEdgeAuditAppendOnly(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	setup(cur)
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("bob")))
	id := SubmitContribution(cross(cur), 1, url, h1, "")
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("alice")))
	AcceptSubmission(cross(cur), id, "ok")
	if len(audit) != 4 || audit[0].kind != "community_created" || audit[3].kind != "review_accepted" {
		t.Fatal("expected 4 ordered audit events")
	}
	mustPanic(t, "second accept", func() { AcceptSubmission(cross(cur), id, "again") })
	if len(audit) != 4 {
		t.Fatal("failed actions must not add audit events")
	}
	for i, e := range audit {
		if e.seq != i+1 {
			t.Fatal("audit sequence must be gapless")
		}
	}
}
