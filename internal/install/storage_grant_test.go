package install

import (
	"testing"

	"github.com/dabbers/devex/internal/appspec"
)

// An app that never asked for storage must not be handed its credentials:
// what an app is given bounds what a compromised one reaches.
func TestStorageIsNotGrantedToAnAppThatDidNotAskForIt(t *testing.T) {
	env, _ := Environment(&appspec.Spec{}, Provided{Storage: Storage{
		Bucket: "dabberz", AccessKey: "ak", SecretKey: "sk", Prefix: "ins_x/",
	}})
	for _, name := range []string{"STORAGE_BUCKET", "STORAGE_ACCESS_KEY", "STORAGE_SECRET_KEY", "STORAGE_PREFIX"} {
		if _, ok := env[name]; ok {
			t.Errorf("%s handed to an app that did not declare storage", name)
		}
	}
}
