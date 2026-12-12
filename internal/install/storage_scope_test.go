package install

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"
)

// Covers the caller, not the mapping. Environment() will happily emit whatever
// prefix it is handed, so a unit test that hands it one proves nothing about
// whether anything sets it -- and for a while, nothing did. This installs for
// real and reads back what was sealed.
func TestAnInstallationsStoragePrefixIsItsOwn(t *testing.T) {
	if testing.Short() {
		t.Skip("compiles an app and provisions a database")
	}
	dsn := os.Getenv(clusterEnv)
	if dsn == "" {
		t.Skip("set " + clusterEnv + " to a superuser DSN to run the install")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	installer, _, owner, _, _ := newInstaller(t, dsn)
	installation, err := installer.Install(ctx, Request{UserID: owner.ID, App: "forms", Name: "scoped"})
	if err != nil {
		t.Fatalf("install: %v", err)
	}

	env, err := installer.deps.Vault.Environment(ctx, installation.RepoID)
	if err != nil {
		t.Fatalf("read sealed environment: %v", err)
	}

	prefix := env["STORAGE_PREFIX"]
	switch {
	case prefix == "":
		t.Fatal("STORAGE_PREFIX is empty: every installation would share one namespace")
	case !strings.HasPrefix(prefix, installation.ID):
		// The fixture seeds a fixed "forms/" so that a prefix nobody set still
		// looks plausible. Anything but this installation's own id means the
		// stand-in survived and provision() did not scope it.
		t.Fatalf("STORAGE_PREFIX is %q, not scoped to installation %s", prefix, installation.ID)
	case !strings.HasSuffix(prefix, "/"):
		t.Errorf("prefix %q has no separator, so inst_aa would match inst_aaa", prefix)
	}
}
