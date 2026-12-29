# SUTEMI — Firefox branding configuration (browser/branding/sutemi/configure.sh)
# Note: In Firefox 140+/162.0.2, project flags such as MOZ_APP_VENDOR and
# MOZ_APP_PROFILE can only be set via imply_option() in moz.configure (setting
# them here raises InvalidOptionError: "can not be set by confvars. Values are
# accepted from: implied"). App name, basename, and distribution ID are passed
# through configs/common/mozconfig options.
MOZ_APP_DISPLAYNAME="Sutemi"
