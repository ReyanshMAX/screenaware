import pygame, random

CELL, W, H = 20, 30, 20
pygame.init()
screen = pygame.display.set_mode((W * CELL, H * CELL))
snake, direction = [(5, 5)], (1, 0)
food = (random.randrange(W), random.randrange(H))
clock = pygame.time.Clock()

while True:
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            raise SystemExit
        if e.type == pygame.KEYDOWN:
            direction = {pygame.K_UP: (0, -1), pygame.K_DOWN: (0, 1),
                         pygame.K_LEFT: (-1, 0), pygame.K_RIGHT: (1, 0)}.get(e.key, direction)
    head = (snake[0][0] + direction[0], snake[0][1] + direction[1])
    if head in snake:
        print("Game over, score", len(snake))
        break
    snake.insert(0, head)
    if head == food:
        food = (random.randrange(W), random.randrange(H))
    else:
        snake.pop()
    clock.tick(10)
