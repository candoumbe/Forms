# Forms designer

A browser-only React, Vite and TypeScript application for designing `Candoumbe.Forms` forms. It has no server, runtime C# compiler, WebAssembly or browser-executed .NET. Vite builds static assets; use any static file server for `dist/`.

```sh
cd web/form-designer
npm ci
npm run dev
npm test
npm run build
```

Add fields, edit their properties and drag the grip to reorder them. The arrow buttons provide a keyboard-accessible alternative. The preview and HTML/C# outputs update when the visual form changes. Apply edited C# or JSON explicitly; an error leaves the current form unchanged. Use the copy buttons (clipboard access requires a secure context) or select the text. Local save/reopen uses this browser's localStorage, with one versioned slot; clearing browser data removes it. No data is sent to a service.

## JSON contract

The JSON is the `System.Text.Json` web/camel-case form shape used by `Form.ToString()`: `fields` is ordered, `meta` is a `Link`, and each field's `type` is the numeric `FormFieldType` enum: String=0, Date=1, DateTime=2, Integer=3, Number=4, Decimal=5, Array=6, Set=7, Time=8. Options are objects with `label` and `value`; values may be any JSON value, including nested objects and arrays. Strings, booleans, null and numbers retain their JSON type. Use the options JSON editor to change them. Names and labels are separate, optional field properties.

Supported field properties are `type`, `name`, `label`, `description`, `placeholder`, `pattern`, `enabled`, `required`, `secret`, `minLength`, `maxLength`, `min`, `max`, `minSize`, `maxSize` and `options`. Metadata supports `href`, `relations`, `method`, `title` and the read-only, href-derived `template`. An imported `template` must agree with `href`; C# regenerates it from `Href`. Duplicate or null link relations cannot be preserved by `Link` and are rejected. Length and size constraints must be non-negative 32-bit integers; min/max must be finite values in the C# `float` range. Numbers use JavaScript's double precision; integers outside its safe range are rejected rather than silently rounded. Unknown and duplicate properties, unsupported enums, non-JSON option values, invalid types, and options on non-Array/Set fields are rejected with a path.

`FormField.Options` changes `Type` to Array in the C# model. JSON export puts `type` **after** `options` so a `System.Text.Json` deserializer restores Set correctly. The C# output similarly assigns `Type` last. Some other serializers may use different policies; use camel-case property names and numeric enums. Null properties may be omitted by C#'s web serializer.

## C# subset

The C# editor accepts a single `new Form { ... }` object initializer (optional trailing semicolon) with `new FormField[] { ... }`, `new FormField { ... }`, `new Link { ... }`, `new string[] { ... }`, `new FormFieldOption[] { ... }`, and `new FormFieldOption("label", value)`. Empty constructor parentheses, comments, trailing commas, null, boolean, numeric and normal escaped string literals, `FormFieldType` members, and `LinkRelation` constants are supported. As in C#, setting `Options` changes the type to Array; put `Type = FormFieldType.Set` after it for Set. The generated snippet requires `using Candoumbe.Forms;` and, when nested option values are present, `using System.Text.Json;`.

For JSON arrays and objects in options, the generated form uses the one explicitly recognized expression `JsonSerializer.Deserialize<object>("<escaped JSON>")`. This is parsed as data; **no C# is executed**. Every other method call, arbitrary expression, constructor, property, statement, collection syntax or type is rejected with a line and column. The supported syntax is intentionally narrower than C#. In particular, `FormBuilder<T>` depends on reflected .NET model types, attributes and expressions, which are not available in a static browser client, and is not accepted. Convert builder results to the initializer/JSON subset before import.

## HTML and limitations

The generated standard HTML is a vertically arranged form. String maps to text (or password when secret), Date to date, DateTime to `datetime-local`, Time to time, Integer to number with step 1, Number/Decimal to number with step any, and Array/Set to multiple selects. Select option values are strings in HTML; non-string JSON values are represented by their JSON text. A browser submits strings, so consuming applications must convert them if typed values are required. No form action is inferred from the metadata link.

Required, enabled, descriptions, labels, placeholders and applicable text/numeric constraints map to HTML attributes. `minSize`/`maxSize`, Set uniqueness, and non-applicable constraints have no direct equivalent in standard HTML and remain in the model/C#/JSON rather than being silently lost; enforce them in the consuming application. HTML date/time formats and regex semantics differ from .NET validation. Textarea, slider, free placement and arbitrary C# are out of scope. The preview is sandboxed and the responsive editor switches to a single column on narrow screens.
