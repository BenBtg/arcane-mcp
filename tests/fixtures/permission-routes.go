package fixture

func register(api interface{}, h interface{}) {
	middleware.RegisterWithPermission(api, huma.Operation{
		OperationID: "get-container",
		Description: "A ) in a string",
	}, authz.PermContainersRead, h.Get)
	middleware.RegisterWithActionPermissions(api, huma.Operation{
		OperationID: "container-action",
	}, "action", map[string]string{
		"start": authz.PermContainersStart,
		"stop":  authz.PermContainersStop,
	}, h.Action)
	handlerutil.RegisterSecured(api, handlerutil.Operation("wrapped", method, path),
		authz.PermContainersRead, h.Get)
}
