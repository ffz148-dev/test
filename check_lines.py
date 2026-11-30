with open('app.js', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i, l in enumerate(lines[390:470], 391):
    print(f"{i}: {l}", end='')
